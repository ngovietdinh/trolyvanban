"""Sửa phần mở đầu (căn cứ ban hành) của văn bản quét; từng chỗ đã đọc lại, số luật đối chiếu với danh mục."""
import re
CHUNG=[(r'sửa đôi','sửa đổi'),(r'b[ôồ] sung','bổ sung'),(r'bổ Sung','bổ sung'),(r'SỐ (?=\d)','số '),(r'kê từ','kể từ'),(r'NĐ- ?\n?CP','NĐ-CP'),(r'BQP- BTC','BQP-BTC'),(r' /(QH|NĐ)',r'/\1'),(r'QH 15','QH15'),(r'⁄',''),(r"[,;:]+(?=[;.])",''),(r';,(?=\n|$)',';'),(r"['!](?=\.?;?(\n|$))",'')]
RIENG={
'bltths-2026':[('203/2025/0H135','203/2025/QH15')],
'hien-mo':[('QH15:','QH15;')],
'nq-29-2026':[('203/QH15','203/2025/QH15'),('số 5 17/2014','số 57/2014'),('87/2025 / QH15','87/2025/QH15'),('87/2025 /QH15','87/2025/QH15')],
'nq-205-2025':[('64/2025/QH15\n','64/2025/QH15;\n')],
'luat-62-2026':[('88⁄2015QH13','88/2015/QH13'),('882015QH13','88/2015/QH13'),('sửa đổi bổ sung một số điều theo Luật số 56','sửa đổi, bổ sung một số điều theo Luật số 56'),('108/2025','108/2025')],
'luat-42-2026':[('118/2025/QH5','118/2025/QH15'),('số 5 3/20249Qh 15','số 55/2024/QH15')],
'nd-gtgt':[('181/2025NĐ-CP','181/2025/NĐ-CP')],
'nd-ho-kd':[('QH!5','QH15'),('\nChương\nQUY ĐỊNH CHUNG',''),('67/2023/QH15','67/2025/QH15'),('số ¡ 16/2025','số 116/2025'),('127/2023/QH35','127/2025/QH15'),('143/2025/QH135','143/2025/QH15'),('09/2026/QH16:','09/2026/QH16;'),('cơ chế Chính sách','cơ chế, chính sách'),('tư nhân,;','tư nhân;'),('cá nhân kinh doanh”.','cá nhân kinh doanh.')],
'xp-thue':[('13 tháng 6 năm 2010','13 tháng 6 năm 2019'),('tháng 7 lá¡n 2026','tháng 7 năm 2026'),('Luật TỔ chức','Luật Tổ chức'),('lãng phi;','lãng phí;'),('của Chính phủ Sửa đổi','của Chính phủ sửa đổi')],
'xp-kdbh':[('kinh doanh bảo hiểm\nNghị','kinh doanh bảo hiểm.\nNghị'),('bảo hiểm. ”.','bảo hiểm.”.')],
'nq-164-2024':[('Việt Nam,\n','Việt Nam;\n')],
'xp-thuong-mai-2026':[('122/2025/QH15,\n','122/2025/QH15;\n'),('15/201 2/CHÌ 3','15/2012/QH13'),('36/2005/QH]','36/2005/QH11')],
'ttlt-01-2017':[('Bộ trưởng Bộ Quốc\nphòng','Bộ trưởng Bộ Quốc phòng')],
'nd-pctn':[('\na) Lộ',''),("tham nhũng'.",'tham nhũng.')],
'nd-08-2015':[('ngày 2l tháng','ngày 21 tháng'),('ngày 1S tháng 8','ngày 15 tháng 8'),('tháng 1] năm','tháng 11 năm')],
'nd-06-2019':[('hoang đã','hoang dã'),('loài động\nvật','loài động vật'),('nguy cấp.!.','nguy cấp.'),('nguy cấp,\nquý','nguy cấp, quý'),('nguy cấp\ncó các','nguy cấp có các'),('như sau::','như sau:'),('06/201 %NĐ','06/2019/NĐ'),(';: Theo','; Theo'),('nông thôn.: Chính','nông thôn; Chính')],
}
def sua(i,dau):
    s='\n'.join(l for t in dau for l in t.split('\n'))
    s=re.sub(r"(\d)⁄/?(\d{4}/)",r'\1/\2',s); s=s.replace('108/⁄2025','108/2025').replace('2025⁄/QH','2025/QH')
    for k in (0,1):
        for a,b in RIENG.get(i,[]): s=s.replace(a,b)
        for a,b in CHUNG: s=re.sub(a,b,s)
    s=re.sub(r'(?m)^(Căn cứ [^;]{10,400}|Theo đề nghị [^;]{5,200}),$',r'\1;',s)
    s=re.sub(r'(QH\d\d), (?=Căn cứ)',r'\1; ',s); s=re.sub(r'(năm \d{4}), (?=Căn cứ)',r'\1; ',s)
    return s.split('\n')
