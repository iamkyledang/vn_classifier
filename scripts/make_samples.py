"""Create demo upload files (TXT, DOCX, PDF, PNG) in samples/.

    python scripts/make_samples.py

Texts are written for the demo video; they are NOT part of the training data.
"""
from pathlib import Path

from docx import Document
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

OUT = Path(__file__).resolve().parent.parent / "samples"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

SAMPLES = {
    "01_phan_anh_phong_may.txt": (
        "Phản ánh về phòng máy tính",
        "Kính gửi nhà trường,\n\nPhòng máy H6-302 quá nóng vì máy lạnh không hoạt động. Nhiều máy tính bị hỏng, "
        "máy chiếu thường xuyên mất tín hiệu và wifi rất yếu nên sinh viên không thể thực hành.\n\n"
        "Đề nghị nhà trường sớm sửa chữa và nâng cấp thiết bị phòng máy.\n\nTrân trọng.",
    ),
    "02_gop_y_chuong_trinh_dao_tao.docx": (
        "Góp ý chương trình đào tạo ngành Khoa học Máy tính",
        "Chương trình đào tạo hiện nay có quá nhiều môn lý thuyết, trong khi số tín chỉ thực hành còn ít.\n"
        "Đề cương môn học nên cập nhật thêm kiến thức thực tế, có nhiều ví dụ và đồ án hơn.\n"
        "Lịch học và lịch thi cần được thông báo sớm để sinh viên chủ động sắp xếp.",
    ),
    "03_danh_gia_giang_vien.pdf": (
        "Phiếu đánh giá giảng viên học kỳ 1",
        "Thầy giảng bài rất nhiệt tình, dễ hiểu và luôn tận tâm giải đáp thắc mắc của sinh viên.\n"
        "Tuy nhiên thầy nói hơi nhanh, đôi khi đến lớp trễ.\n"
        "Mong thầy tiếp tục chia sẻ kinh nghiệm thực tế trong các buổi lên lớp.",
    ),
    "04_de_nghi_ho_tro_sinh_vien.txt": (
        "Đề nghị hỗ trợ hoạt động sinh viên",
        "Kính gửi nhà trường,\n\nChúng em mong nhà trường tổ chức thêm các hoạt động ngoại khóa, "
        "câu lạc bộ kỹ năng mềm và chương trình tư vấn việc làm cho sinh viên năm cuối.\n\n"
        "Ngoài ra, thủ tục xin học bổng và giấy xác nhận sinh viên nên được hướng dẫn rõ ràng hơn.",
    ),
    "05_thong_bao_scan.png": (
        "Thông báo bảo trì thiết bị",
        "Phòng thí nghiệm B4 tạm ngưng hoạt động từ ngày 10/12\nđể bảo trì máy lạnh, máy chiếu và hệ thống điện.\n"
        "Sinh viên vui lòng chuyển sang phòng máy H6.",
    ),
}


def write_txt(path, title, body):
    path.write_text(f"{title}\n\n{body}\n", encoding="utf-8")


def write_docx(path, title, body):
    doc = Document()
    doc.add_heading(title, level=1)
    for para in body.split("\n"):
        doc.add_paragraph(para)
    doc.save(path)


def write_pdf(path, title, body):
    pdfmetrics.registerFont(TTFont("DejaVu", FONT))
    pdfmetrics.registerFont(TTFont("DejaVu-Bold", FONT_BOLD))
    c = canvas.Canvas(str(path), pagesize=A4)
    width, height = A4
    c.setFont("DejaVu-Bold", 15)
    c.drawString(60, height - 80, title)
    c.setFont("DejaVu", 11)
    y = height - 120
    for line in body.split("\n"):
        c.drawString(60, y, line)
        y -= 20
    c.showPage()
    c.save()


def write_png(path, title, body):
    img = Image.new("RGB", (1400, 520), "white")
    draw = ImageDraw.Draw(img)
    draw.text((60, 50), title, fill="black", font=ImageFont.truetype(FONT_BOLD, 40))
    y = 140
    for line in body.split("\n"):
        draw.text((60, y), line, fill="black", font=ImageFont.truetype(FONT, 34))
        y += 60
    img.save(path)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    writers = {".txt": write_txt, ".docx": write_docx, ".pdf": write_pdf, ".png": write_png}
    for name, (title, body) in SAMPLES.items():
        path = OUT / name
        writers[path.suffix](path, title, body)
        print("wrote", path.relative_to(OUT.parent))
