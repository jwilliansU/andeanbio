import sys
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from layout import disposicion
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from reportlab.lib.colors import HexColor, black

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://jwilliansu.github.io/andeanbio/"
SALIDA = sys.argv[2] if len(sys.argv) > 2 else "etiquetas_QR_CRIBA_Moray.pdf"
COL = {"M": "#d9730d", "U": "#0a86a8", "P": "#6b3fa0", "O": "#d6336c"}
W, H = A4
NC, NF = 3, 8
MX, MY = 10*mm, 12*mm
LW, LH = (W-2*MX)/NC, (H-2*MY)/NF

def qr(c, data, x, y, size):
    w = QrCodeWidget(data, barLevel="M")
    b = w.getBounds(); bw, bh = b[2]-b[0], b[3]-b[1]
    d = Drawing(size, size, transform=[size/bw, 0, 0, size/bh, 0, 0]); d.add(w)
    renderPDF.draw(d, c, x, y)

c = canvas.Canvas(SALIDA, pagesize=A4)
c.setTitle("Etiquetas QR – Ensayo Moray 2026–2027 (CRIBA – UNSAAC)")
D = disposicion()
for i, d in enumerate(D):
    k = i % (NC*NF)
    if k == 0 and i:
        c.showPage()
    if k == 0:
        c.setFont("Helvetica", 7); c.setFillColor(HexColor("#666666"))
        c.drawString(MX, H-7*mm, f"AndeanBio-AI · Etiquetas de campo, Moray 2026–2027 · Hoja {i//(NC*NF)+1} de 5 · Recortar por las líneas punteadas y plastificar")
    col, fil = k % NC, k // NC
    x0, y0 = MX+col*LW, H-MY-(fil+1)*LH
    # línea de corte
    c.setDash(2, 2); c.setStrokeColor(HexColor("#9a9a9a")); c.setLineWidth(0.4)
    c.rect(x0, y0, LW, LH); c.setDash()
    # franja de color de la especie
    c.setFillColor(HexColor(COL[d["letra"]])); c.rect(x0, y0, 4.5*mm, LH, stroke=0, fill=1)
    tx = x0+7*mm
    c.setFillColor(black); c.setFont("Helvetica-Bold", 13.5)
    c.drawString(tx, y0+LH-10*mm, d["codigo"])
    c.setFont("Helvetica-Bold", 9); c.drawString(tx, y0+LH-15.5*mm, d["especie"])
    c.setFont("Helvetica-Oblique", 7.5); c.drawString(tx, y0+LH-19.5*mm, d["cient"])
    c.setFont("Helvetica", 7.5)
    c.drawString(tx, y0+LH-24.5*mm, f"Sector {d['sector']} · Fila {d['fila']} · Col. {d['columna']}")
    c.setFont("Helvetica", 6.5); c.setFillColor(HexColor("#444444"))
    c.drawString(tx, y0+3.5*mm, "Moray 2026–27 · CRIBA – UNSAAC")
    s = 22*mm
    qr(c, f"{BASE}#{d['codigo']}", x0+LW-s-2*mm, y0+7*mm, s)
c.save()
print("ok", SALIDA)
