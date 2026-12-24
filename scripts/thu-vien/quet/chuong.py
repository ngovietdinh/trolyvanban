"""Tên chương, mục chép từ ảnh, áp sau cùng. {id: [(điều đầu, ch, chT, mu, muT)]}"""
import json,sys
C={'nd-pctn':[
('3','Chương II','TRÁCH NHIỆM GIẢI TRÌNH','Mục 1','NỘI DUNG, ĐIỀU KIỆN TIẾP NHẬN YÊU CẦU GIẢI TRÌNH, TRƯỜNG HỢP TỪ CHỐI YÊU CẦU GIẢI TRÌNH, NỘI DUNG KHÔNG THUỘC PHẠM VI GIẢI TRÌNH VÀ TRÁCH NHIỆM CỦA NGƯỜI ĐỨNG ĐẦU TRONG VIỆC THỰC HIỆN TRÁCH NHIỆM GIẢI TRÌNH'),
('8',0,0,'Mục 2','QUYỀN, NGHĨA VỤ CỦA NGƯỜI YÊU CẦU GIẢI TRÌNH VÀ NGƯỜI THỰC HIỆN TRÁCH NHIỆM GIẢI TRÌNH'),
('10',0,0,'Mục 3','TRÌNH TỰ, THỦ TỤC THỰC HIỆN VIỆC GIẢI TRÌNH'),
('15','Chương III','ĐÁNH GIÁ VỀ CÔNG TÁC PHÒNG, CHỐNG THAM NHŨNG','',''),
('22','Chương IV','THỰC HIỆN QUY TẮC ỨNG XỬ CỦA NGƯỜI CÓ CHỨC VỤ, QUYỀN HẠN TRONG CƠ QUAN, TỔ CHỨC, ĐƠN VỊ','Mục 1','THỜI HẠN NGƯỜI CÓ CHỨC VỤ, QUYỀN HẠN KHÔNG ĐƯỢC THÀNH LẬP, GIỮ CHỨC DANH, CHỨC VỤ QUẢN LÝ, ĐIỀU HÀNH DOANH NGHIỆP TƯ NHÂN, CÔNG TY TRÁCH NHIỆM HỮU HẠN, CÔNG TY CỔ PHẦN, CÔNG TY HỢP DANH, HỢP TÁC XÃ SAU KHI THÔI GIỮ CHỨC VỤ'),
('24',0,0,'Mục 2','QUY ĐỊNH VỀ VIỆC TẶNG QUÀ VÀ NHẬN QUÀ TẶNG'),
('29',0,0,'Mục 3','KIỂM SOÁT XUNG ĐỘT LỢI ÍCH'),
('36','Chương V','VỊ TRÍ CÔNG TÁC VÀ THỜI HẠN ĐỊNH KỲ CHUYỂN ĐỔI','',''),
('39a','Chương Va','THẨM QUYỀN CỦA CƠ QUAN THANH TRA TRONG THANH TRA VỤ VIỆC CÓ DẤU HIỆU THAM NHŨNG','',''),
('40','Chương VI','TẠM ĐÌNH CHỈ CÔNG TÁC, TẠM THỜI CHUYỂN SANG VỊ TRÍ CÔNG TÁC KHÁC ĐỐI VỚI NGƯỜI CÓ CHỨC VỤ, QUYỀN HẠN CÓ HÀNH VI VI PHẠM LIÊN QUAN ĐẾN THAM NHŨNG','Mục 1','THẨM QUYỀN RA QUYẾT ĐỊNH TẠM ĐÌNH CHỈ, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC ĐỐI VỚI NGƯỜI CÓ CHỨC VỤ, QUYỀN HẠN'),
('43',0,0,'Mục 2','CĂN CỨ TẠM ĐÌNH CHỈ CÔNG TÁC, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC; QUYỀN VÀ NGHĨA VỤ CỦA NGƯỜI RA QUYẾT ĐỊNH, NGƯỜI CÓ CHỨC VỤ, QUYỀN HẠN BỊ TẠM ĐÌNH CHỈ, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC'),
('46',0,0,'Mục 3','TRÌNH TỰ, THỦ TỤC, THỜI HẠN TẠM ĐÌNH CHỈ CÔNG TÁC, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC; HỦY BỎ VÀ CÔNG KHAI QUYẾT ĐỊNH HỦY BỎ VIỆC TẠM ĐÌNH CHỈ CÔNG TÁC, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC'),
('51',0,0,'Mục 4','CHẾ ĐỘ, CHÍNH SÁCH; BỒI THƯỜNG, KHÔI PHỤC LẠI QUYỀN, LỢI ÍCH HỢP PHÁP ĐỐI VỚI NGƯỜI BỊ TẠM ĐÌNH CHỈ, TẠM THỜI CHUYỂN VỊ TRÍ CÔNG TÁC KHÁC'),
('53','Chương VII','ÁP DỤNG BIỆN PHÁP PHÒNG, CHỐNG THAM NHŨNG TRONG DOANH NGHIỆP, TỔ CHỨC KHU VỰC NGOÀI NHÀ NƯỚC','Mục 1','CÁC BIỆN PHÁP PHÒNG, CHỐNG THAM NHŨNG TRONG DOANH NGHIỆP, TỔ CHỨC XÃ HỘI KHU VỰC NGOÀI NHÀ NƯỚC'),
('56',0,0,'Mục 2','THANH TRA VIỆC THỰC HIỆN CÁC QUY ĐỊNH CỦA PHÁP LUẬT VỀ PHÒNG, CHỐNG THAM NHŨNG ĐỐI VỚI DOANH NGHIỆP, TỔ CHỨC XÃ HỘI KHU VỰC NGOÀI NHÀ NƯỚC'),
('64','Chương VIII','CUNG CẤP THÔNG TIN THEO YÊU CẦU CỦA CƠ QUAN, TỔ CHỨC','',''),
('70','Chương IX','CHẾ ĐỘ THÔNG TIN, BÁO CÁO VỀ PHÒNG, CHỐNG THAM NHŨNG','',''),
('76','Chương X','XỬ LÝ TRÁCH NHIỆM NGƯỜI ĐỨNG ĐẦU, CẤP PHÓ CỦA NGƯỜI ĐỨNG ĐẦU CƠ QUAN, TỔ CHỨC, ĐƠN VỊ KHI ĐỂ XẢY RA THAM NHŨNG VÀ XỬ LÝ VI PHẠM ĐỐI VỚI HÀNH VI KHÁC VI PHẠM PHÁP LUẬT VỀ PHÒNG, CHỐNG THAM NHŨNG','Mục 1','XỬ LÝ TRÁCH NHIỆM NGƯỜI ĐỨNG ĐẦU, CẤP PHÓ CỦA NGƯỜI ĐỨNG ĐẦU CƠ QUAN, TỔ CHỨC, ĐƠN VỊ KHI ĐỂ XẢY RA THAM NHŨNG TRONG CƠ QUAN, TỔ CHỨC, ĐƠN VỊ DO MÌNH QUẢN LÝ, PHỤ TRÁCH'),
('81',0,0,'Mục 2','XỬ LÝ KỶ LUẬT, XỬ PHẠT VI PHẠM HÀNH CHÍNH ĐỐI HÀNH VI KHÁC VI PHẠM PHÁP LUẬT VỀ PHÒNG, CHỐNG THAM NHŨNG'),
('88','Chương XI','ĐIỀU KHOẢN THI HÀNH','','')],
'nq-29-2026':[('11','Chương III',0,'','')],
'nd-08-2015':[('111','Chương IX','ĐIỀU KHOẢN THI HÀNH','','')]}
def ap(i,r):
    for a in r['dieu']:
        for k in ('chT','muT'):
            if a.get(k): a[k]=a[k].upper().rstrip('?.; ')
    L=C.get(i)
    if not L: return
    if i=='nq-29-2026':
        for a in r['dieu']:
            if a.get('ch')=='Chương II' and a['so'] in ('11','12','13','14','15'): a['ch']='Chương III'
        return
    M={x[0]:x for x in L}; c=None
    for a in r['dieu']:
        if a['so'] in M:
            x=M.pop(a['so']); c=[x[1] or c[0],x[2] or c[1],x[3],x[4]]
        if c: a['ch'],a['chT'],a['mu'],a['muT']=c
    if M: print('  !! chương thiếu',i,list(M))
if __name__=='__main__':
    for i in sys.argv[1:]:
        f='w4/%s.json'%i; r=json.load(open(f)); ap(i,r); json.dump(r,open(f,'w'),ensure_ascii=False)
