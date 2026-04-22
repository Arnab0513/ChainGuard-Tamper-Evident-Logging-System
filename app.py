import hashlib
import io
import json
import os
from datetime import datetime, timezone

from flask import Flask, jsonify, render_template, request, send_file
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

app = Flask(__name__)
LOG_FILE = "logs.json"
REPORT_FILE = "verification_report.txt"


def compute_hash(index, timestamp, data_str, prev_hash):
    raw = f"{index}{timestamp}{data_str}{prev_hash}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def load_logs():
    if not os.path.exists(LOG_FILE):
        return []
    with open(LOG_FILE, "r") as f:
        return json.load(f)


def save_logs(logs):
    with open(LOG_FILE, "w") as f:
        json.dump(logs, f, indent=2)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/logs", methods=["GET"])
def get_logs():
    return jsonify(load_logs())


@app.route("/api/logs", methods=["POST"])
def add_log():
    data = request.get_json()
    event_type = data.get("event_type", "").strip()
    description = data.get("description", "").strip()
    if not event_type or not description:
        return jsonify({"error": "event_type and description are required"}), 400

    logs = load_logs()
    prev_hash = logs[-1]["hash"] if logs else "0" * 64
    timestamp = datetime.now(timezone.utc).isoformat()
    index = len(logs)
    
    data_dict = {
        "event_type": event_type,
        "description": description
    }
    data_str = json.dumps(data_dict, sort_keys=True)
    
    block_hash = compute_hash(index, timestamp, data_str, prev_hash)

    entry = {
        "index": index,
        "timestamp": timestamp,
        "data": data_dict,
        "prev_hash": prev_hash,
        "hash": block_hash,
    }
    logs.append(entry)
    save_logs(logs)
    return jsonify(entry), 201


@app.route("/api/verify", methods=["GET"])
def verify_logs():
    logs = load_logs()
    issues = []
    expected_prev = "0" * 64

    for i, entry in enumerate(logs):
        if entry["index"] != i:
            issues.append({
                "index": i,
                "type": "REORDER",
                "detail": f"Entry at position {i} has stored index={entry['index']}"
            })

        if entry["prev_hash"] != expected_prev:
            issues.append({
                "index": i,
                "type": "CHAIN_BREAK",
                "detail": f"prev_hash mismatch at position {i} — entry deleted or reordered"
            })

        data_str = json.dumps(entry["data"], sort_keys=True)
        recomputed = compute_hash(
            entry["index"],
            entry["timestamp"],
            data_str,
            entry["prev_hash"],
        )
        if recomputed != entry["hash"]:
            issues.append({
                "index": i,
                "type": "TAMPERED",
                "detail": f"Hash mismatch at index {i} — content was modified"
            })

        expected_prev = entry["hash"]

    status = "OK" if not issues else "TAMPERED"
    result = {
        "status": status,
        "total_logs": len(logs),
        "issues": issues,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }

    lines = [
        "=" * 60,
        f"TAMPER-EVIDENT LOG VERIFICATION REPORT",
        f"Generated : {result['verified_at']}",
        f"Total Logs: {result['total_logs']}",
        f"Status    : {result['status']}",
        "=" * 60,
    ]
    if issues:
        lines.append("\nISSUES DETECTED:\n")
        for issue in issues:
            lines.append(f"  [{issue['type']}] @ index {issue['index']}: {issue['detail']}")
    else:
        lines.append("\nAll logs passed integrity verification. No tampering detected.")
    lines.append("\n" + "=" * 60)

    with open(REPORT_FILE, "w") as f:
        f.write("\n".join(lines))

    return jsonify(result)


@app.route("/api/tamper", methods=["POST"])
def tamper_log():
    logs = load_logs()
    if not logs:
        return jsonify({"error": "No logs to tamper"}), 400
    
    # Tamper the last block to simulate an attack
    target = logs[-1]
    target["data"]["description"] = "TAMPERED DATA (Simulation)"
    save_logs(logs)
    
    return jsonify({"success": True, "message": f"Block {target['index']} tampered."})


@app.route("/api/logs/clear", methods=["DELETE"])
def clear_logs():
    save_logs([])
    return jsonify({"message": "Logs cleared"})


@app.route("/api/report/pdf", methods=["GET"])
def download_pdf_report():
    from datetime import timedelta

    IST = timezone(timedelta(hours=5, minutes=30))

    # ── Run verification ──
    logs = load_logs()
    issues = []
    expected_prev = "0" * 64
    for i, entry in enumerate(logs):
        if entry.get("prev_hash") != expected_prev:
            issues.append({"index": i, "type": "CHAIN_BREAK",
                           "detail": f"prev_hash mismatch at index {i}"})
        data_str = json.dumps(entry.get("data", {}), sort_keys=True)
        recomputed = compute_hash(
            entry.get("index", i), entry.get("timestamp", ""),
            data_str, entry.get("prev_hash", ""))
        if recomputed != entry.get("hash"):
            issues.append({"index": i, "type": "TAMPERED",
                           "detail": f"Hash mismatch at index {i}"})
        expected_prev = entry.get("hash")

    status = "OK" if not issues else "TAMPERED"
    now_ist = datetime.now(IST)
    verified_at = now_ist.strftime("%d %b %Y, %I:%M:%S %p IST")

    # ── Colors ──
    DARK = colors.HexColor("#0B1220")
    SURFACE = colors.HexColor("#111827")
    BORDER = colors.HexColor("#E5E7EB")
    MUTED = colors.HexColor("#6B7280")
    TEXT = colors.HexColor("#111827")
    GREEN = colors.HexColor("#059669")
    RED = colors.HexColor("#DC2626")
    ACCENT = colors.HexColor("#3B82F6")
    ZEBRA = colors.HexColor("#F9FAFB")

    # ── Page footer ──
    def add_footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(MUTED)
        w = A4[0]
        canvas.drawCentredString(w / 2, 15 * mm,
                                 f"ChainGuard Verification Report · Generated {verified_at} · Page {canvas.getPageNumber()}")
        canvas.restoreState()

    # ── Build PDF ──
    buf = io.BytesIO()
    pw = A4[0] - 40 * mm  # printable width
    doc = SimpleDocTemplate(buf, pagesize=A4,
                            leftMargin=20 * mm, rightMargin=20 * mm,
                            topMargin=20 * mm, bottomMargin=25 * mm)
    elements = []

    # ── Header banner ──
    banner_data = [[
        Paragraph(
            '<font color="#FFFFFF" size="16"><b>ChainGuard</b></font>'
            '&nbsp;&nbsp;'
            '<font color="#9CA3AF" size="10">Verification Report</font>',
            getSampleStyleSheet()["Normal"]
        )
    ]]
    banner = Table(banner_data, colWidths=[pw])
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), DARK),
        ("TOPPADDING", (0, 0), (-1, -1), 14),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 14),
        ("LEFTPADDING", (0, 0), (-1, -1), 16),
        ("ROUNDEDCORNERS", [6, 6, 6, 6]),
    ]))
    elements.append(banner)
    elements.append(Spacer(1, 8 * mm))

    # ── Meta line ──
    meta = ParagraphStyle("Meta", fontName="Helvetica", fontSize=9,
                          textColor=MUTED, spaceAfter=2 * mm)
    elements.append(Paragraph(f"Generated: {verified_at}", meta))
    elements.append(HRFlowable(width="100%", thickness=0.5,
                               color=BORDER, spaceAfter=6 * mm))

    # ── Summary cards row ──
    status_color = GREEN if status == "OK" else RED
    status_label = "Intact" if status == "OK" else "Tampered"

    def _summary_cell(label, value, val_color=TEXT):
        return Paragraph(
            f'<font size="8" color="{MUTED.hexval()}"><b>{label}</b></font><br/>'
            f'<font size="14" color="{val_color.hexval()}"><b>{value}</b></font>',
            getSampleStyleSheet()["Normal"]
        )

    summary_data = [[
        _summary_cell("TOTAL LOGS", str(len(logs))),
        _summary_cell("CHAIN STATUS", status_label, status_color),
        _summary_cell("ISSUES", str(len(issues)),
                      RED if issues else GREEN),
    ]]
    cw3 = pw / 3
    summary_tbl = Table(summary_data, colWidths=[cw3, cw3, cw3])
    summary_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F3F4F6")),
        ("ROUNDEDCORNERS", [4, 4, 4, 4]),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
        ("LINEAFTER", (0, 0), (1, -1), 0.5, BORDER),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    elements.append(summary_tbl)
    elements.append(Spacer(1, 8 * mm))

    # ── Issues ──
    if issues:
        h3 = ParagraphStyle("IssueH", fontName="Helvetica-Bold",
                            fontSize=11, textColor=RED, spaceAfter=4 * mm)
        elements.append(Paragraph(f"⚠ {len(issues)} Issue(s) Detected", h3))
        for iss in issues:
            elements.append(Paragraph(
                f'<b>[{iss["type"]}]</b> index {iss["index"]}: {iss["detail"]}',
                ParagraphStyle("Iss", fontName="Helvetica", fontSize=9,
                               textColor=colors.HexColor("#991B1B"),
                               spaceAfter=2 * mm, leftIndent=8)))
        elements.append(Spacer(1, 4 * mm))

    # ── Log table ──
    if logs:
        sec_h = ParagraphStyle("SecH", fontName="Helvetica-Bold",
                               fontSize=11, textColor=TEXT, spaceAfter=4 * mm)
        elements.append(Paragraph("Log Entries", sec_h))

        cell_style = ParagraphStyle("Cell", fontName="Helvetica", fontSize=8,
                                    leading=11, textColor=TEXT)
        cell_mono = ParagraphStyle("Mono", fontName="Courier", fontSize=7.5,
                                   leading=10, textColor=ACCENT)
        header_style = ParagraphStyle("HdrCell", fontName="Helvetica-Bold",
                                      fontSize=8, leading=11,
                                      textColor=colors.white)

        header = [
            Paragraph("#", header_style),
            Paragraph("Timestamp (IST)", header_style),
            Paragraph("Type", header_style),
            Paragraph("Description", header_style),
            Paragraph("Hash", header_style),
        ]
        rows = [header]

        for entry in logs:
            ts_raw = entry["timestamp"]
            try:
                dt = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
                ts_ist = dt.astimezone(IST).strftime("%d/%m/%Y %H:%M:%S")
            except Exception:
                ts_ist = ts_raw[:19]

            rows.append([
                Paragraph(str(entry["index"] + 1), cell_style),
                Paragraph(ts_ist, cell_style),
                Paragraph(f'<b>{entry.get("data", {}).get("event_type", "")}</b>', cell_style),
                Paragraph(entry.get("data", {}).get("description", "")[:60], cell_style),
                Paragraph(entry.get("hash", "")[:16], cell_mono),
            ])

        col_w = [12 * mm, 36 * mm, 22 * mm, pw - 12*mm - 36*mm - 22*mm - 34*mm, 34 * mm]
        tbl = Table(rows, colWidths=col_w, repeatRows=1)
        tbl.setStyle(TableStyle([
            # Header
            ("BACKGROUND", (0, 0), (-1, 0), SURFACE),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            # Body
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ZEBRA]),
            # Grid
            ("GRID", (0, 0), (-1, 0), 0, SURFACE),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ("LINEBELOW", (0, 0), (-1, -2), 0.3, BORDER),
            # Padding
            ("TOPPADDING", (0, 0), (-1, 0), 8),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
            ("TOPPADDING", (0, 1), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 1), (-1, -1), 6),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        elements.append(tbl)

    # ── No-logs fallback ──
    if not logs:
        elements.append(Spacer(1, 10 * mm))
        elements.append(Paragraph(
            "No log entries recorded.",
            ParagraphStyle("Empty", fontName="Helvetica", fontSize=11,
                           textColor=MUTED, alignment=1)))

    # ── Footer separator ──
    elements.append(Spacer(1, 10 * mm))
    elements.append(HRFlowable(width="100%", thickness=0.5,
                               color=BORDER, spaceAfter=3 * mm))
    elements.append(Paragraph(
        "This report was auto-generated by ChainGuard. "
        "Verify the chain status periodically to ensure log integrity.",
        ParagraphStyle("Foot", fontName="Helvetica", fontSize=8,
                       textColor=MUTED, alignment=1)))

    doc.build(elements, onFirstPage=add_footer, onLaterPages=add_footer)
    buf.seek(0)
    fname = f"chainguard_report_{now_ist.strftime('%Y%m%d_%H%M%S')}.pdf"
    return send_file(buf, mimetype="application/pdf",
                     as_attachment=True, download_name=fname)


if __name__ == "__main__":
    app.run(debug=True, port=5000)