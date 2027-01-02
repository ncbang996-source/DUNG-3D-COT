# Dựng 3D cột thép từ bản vẽ chế tạo (N122) — hướng dẫn cho Claude

Người dùng là kỹ sư kết cấu, soát mô hình 3D theo bản vẽ chế tạo (BVTC). Luôn trả lời **tiếng Việt**.

## Cách làm việc người dùng yêu cầu
- Điều gì không rõ trên bản vẽ: **hỏi lại trước khi làm**, không đoán. Nêu cách hiểu đề xuất kèm ảnh cắt bản vẽ.
- Số liệu lấy **chính xác từ DXF** (toạ độ, hình chi tiết, nhãn), không "gần đúng". Phần phải suy luận thì ghi rõ là suy luận.
- Mô hình phải **không chạm thép** (thép–thép, bản mã–thép), bu lông xuyên đúng các lớp thép. Chạy kiểm tra trước khi báo xong.
- Khi nhắc ảnh người dùng gửi: gọi theo thứ tự trong tin nhắn + mô tả nội dung, không dùng tên file nội bộ.
- Góp ý ưu tiên dạng **file `gop_y_*.json` xuất từ app** (nút "Góp ý" trong file HTML: ghim lên mô hình, tự ghi số thanh /
  bản mã / bu lông, tọa độ mm, mặt, góc nhìn, ảnh). Đọc: `python3 tools/bvtc/read_feedback.py <file.json> <thư mục ảnh>`
  (in từng ý + tách ảnh + in góc nhìn cho `tools/shot.mjs` để chụp lại sau khi sửa). Số thanh trong file = `id` trong scene.
- Góp ý dạng `cmt.docx` (đoạn chữ + ảnh): `unzip`, ghép đoạn văn với `word/media/imageN.png` qua
  `word/_rels/document.xml.rels`.
- Báo kết quả: nêu cái đã sửa theo từng ý góp ý, số liệu đo được, cái còn suy luận/đề xuất cần xác nhận.
- Xong việc: commit + push lên `main` (người dùng làm trên `main`), gửi file `dist/*.html`.

## Dữ liệu
- `data/n122/BVTC_COT_N122-3230.dxf` — bản vẽ chế tạo cột N122 (mọi tờ trong 1 file, toạ độ DXF, tỉ lệ 1/25,
  chi tiết 1/10). Tờ: DT-02, DT-01, DN-02, DN-01 (đã dựng; DN-01 chỉ ghép vào cột, không xuất riêng).
- `data/NC111-32.dxf` + PDF — dự án đầu (cột NC111-32 dựng từ 3DLINE), app gốc `web/`, `src/`.

## Chương trình (bản đồ mã + khóa cấu hình: `docs/BO_DUNG.md` - đọc trước, chỉ mở đúng đoạn mã cần sửa)
- `tools/bvtc/dt02.py` — bộ dựng mọi đoạn thân (tên cũ). Cấu hình tờ trong `tools/bvtc/sheets.py` (`SHEETS`: khung
  mặt đứng, mặt cắt, sườn chân cột, đặc thù tờ). Thêm tờ mới = thêm mục `SHEETS` rồi chạy, xem `brief.py`.
- `tools/bvtc/fixes.py` — bẻ đầu thanh đỉnh, vát góc cột, tìm cỡ vát nhanh (`EndContact`, `first_ok`).
- `tools/bvtc/bvtc_read.py` — đọc mặt đứng 2D thành thanh (nét mép, đường tâm, nét chiều dày, nhãn tiết diện).
- `tools/bvtc/check_dt02.py` — kiểm tra va chạm (khớp đúng hình app dựng: khung lệch, vát, bẻ cánh, bẻ lệch).
- `tools/bvtc/merge_segments.py` — ghép đoạn trên lên đoạn dưới thành 1 mô hình (khớp bản mã nối + bu lông chung);
  `--replace-above`: đoạn trên vẽ lặp phần đỉnh đoạn dưới (DN-01 / DN-02) -> thay phần trên mối nối A-A.
- `tools/bvtc/combine_faces.py`, `tools/bvtc/dn_plans.py` — đoạn 2 kiểu mặt (DN-02): ghép mặt, dựng vách riêng.
- `tools/bvtc/build_n122.sh` (= `build.py`) — dựng TĂNG DẦN cả cột (DT-02, DT-01, DN-02, DN-01), ghép, kiểm chạm,
  đóng gói HTML: chỉ làm lại bước có đầu vào đổi (~80 s khi `--force`, vài giây khi đổi ít). Nhật ký `out/log_*.txt`.
  Cột đủ: `dist/N122_cot_DT-02+DT-01+DN-02+DN-01.html`.
- `tools/bvtc/brief.py <scene>` — in tóm tắt báo cáo dựng (cảnh báo, gỡ chạm, mặt cắt...).
- `tools/bvtc/render_regions.py` — cắt vùng DXF ra PNG để xem bản vẽ.
- `tools/build_standalone.mjs` — đóng gói `web/` + scene JSON thành 1 file HTML (cần `npm install` một lần).
- `tools/shot.mjs` — chụp mô hình từ HTML theo góc camera.
- `web/app.js` — app three.js (vát cánh `cut1/cut2`, bẻ cánh `bends`, bẻ lệch `prof`, tấm đệm `kind: filler`).

- **Phần mềm Windows "Dựng cột 3D"** (`app/` = Electron: `main.cjs` cửa sổ + hộp thoại, `kho.cjs` đọc/ghi file cột,
  `bo_cai.nsi` bộ cài; giao diện `web/dung_cot.js` + `web/dung/`): nhiều cột, mỗi cột 1 file `.cot` trong Documents\Dung cot 3D,
  tự lưu, gửi/nhận file. Tạo cột từ DXF đường tim (3DLINE lớp Beam, số thanh BeamNo) + PDF bảng nhóm/tiết diện kiểu NC111-32.
  Sửa tay: bu lông từng đầu thanh = `m.bl_tay[đầu]` ({doc, ngang, d} mm), bản mã = `data.bm_tay` (theo nút + thanh, vectơ 3D từ nút);
  `banMa(members, sections, bm_tay)` tính lại sau mỗi lần sửa và áp phần sửa tay lên.
  Tự gỡ chạm: `web/dung/go_cham.js` (`goCham` sửa tại chỗ trên bản sao; `kiemHet` mọi cặp chạm + độ lún; `lopBuLong` số lớp thép bu lông xuyên),
  kiểm chạm chính xác theo khối lồi ở `khoi_loi.js`. Cột đã gỡ có `data.go_cham = true` -> `banMa(..., { sat: true })` (mỗi mặt cột 1 bản mã).
  Phần app tự thêm đánh dấu `tu: true` (bm_tay, cut, bends), thanh bị sửa `tu_go`, chuỗi bị ngắt `ngat`; phần sửa tay không bị động vào.
  Nút vách (`go_cham.js`): `xaMat` nhận mặt bên / mặt nghiêng của xà, `tuaCanh` đặt đầu thanh vách 1 bu lông tựa thẳng lên cánh thanh đỡ
  (quy tắc 55 mm + 5 mm/lần, tim bu lông dời <= 4 mm khỏi đường đinh), `beCanh` bẻ cánh đỡ, `deu4` giữ 4 mặt giống nhau.
  Bấm gỡ lại nhiều lần ra cùng kết quả: `m.go_truoc` (phần đã đổi) + `m.go_sau` (dấu kiểm); thanh sửa tay sau khi gỡ không bị trả lại.
  `lopBuLong` chỉ đếm lớp thép cách nhau <= 3 mm (không kể tấm đệm).
  Đầu bu lông (`web/dung/bu_long.js`): `canBuLong` kiểm đầu / đai ốc / đuôi ren cấn thép và bu lông khác (r 0,9d, đầu 0,7d+3, đai ốc 0,8d+3, như N122);
  `demKhe` tự chèn tấm đệm khi khe bản mã - thép 1,5..12 mm; `ghiKep` ghi `b.kep = [đầu, đai ốc]` mm để app vẽ đúng chiều dày kẹp.
  Tự tránh khi gỡ: `tranhBu` lùi đầu thanh <= 120 mm (bu lông đi theo), `buChu` / `tuaCanh` thử chỗ thoáng trước;
  đầu thanh phải giữ chỗ cho thanh khác thì chỉ dời bu lông: `m.bl_lui[đầu]` mm (`luiBl`). Hai lớp thanh vách quay lưng vào nhau cách <= 12 mm
  (đầu xà: thanh ngang dưới, thanh chéo trên) kẹp chung một bản mã (`haiPhia` trong `ban_ma.js`).
  Mặt bên xà xiên so với mặt cột -> bản mã bẻ góc (người dùng chốt, kiểu 117 của N122): `matCot` trong `ban_ma.js`, dựng thành 2 bản mã
  `be: { goc_deg, phan: 'cot' | 'xa' }` cùng nút, đường bẻ tại góc lưng thanh cánh, đường bao vẽ chung trên hình trải phẳng rồi gập.
  Ngưỡng: mặt lệch cánh thanh cánh > ~10° (`SONG_SONG`) là mặt bên xà -> bẻ góc (D111-55 chỉ xiên 14°).
  Thanh chéo trong tiết diện xà (1207): `cheoXa` xoay cánh song song tiết diện, nối vào thanh đứng bằng bản mã bẻ góc `be2` trong mục `bm_tay`
  (`tamBe` / `beVach` trong `ban_ma.js`, 2 phần `be.phan` = 'thanh' | 'do'), thanh đánh dấu `m.cheo`. Đây là đề xuất, chưa được người dùng chốt.
  Bản mã trên CÁNH CÒN LẠI (nằm ngang trên cánh ngang biên xà / thanh ngang): mục `bm_tay` có `canh2: true`, bu lông ghi rõ từng thanh; `cungMat2` / `matCanh2` (`ban_ma.js`),
  `datCanh2` tìm chỗ bu lông, nút "Trên cánh còn lại". Mũi xà chưa nối hai mặt bên (`muiHo`): gỡ chạm tự thêm bản mã ngang (`muiXa`, người dùng chốt kiểu a).
  Bản mã ngang nối 2 thanh đối xứng: sửa bu lông / hình một bên thì bên kia tự theo (`doiCanh2`, `lapDoi`), trừ khi chọn "Chỉ chỗ này".
  Người dùng chốt: 4 MẶT CỘT PHẢI GIỐNG NHAU (xoay 90°: thanh, bản mã, bu lông), chỉ khác ở chỗ lắp xà -> `deuBanMa` lấy bản mã của một góc cột làm mẫu, xoay sang các góc kia.
  Bước cuối khi gỡ: `vatSot` (vát thêm góc mép cánh), `doiSot` (dời đầu thanh dọc trục 5..20 mm, thanh vách một đoạn dời ngang <= 15 mm, hoặc dời
  riêng bu lông bản mã <= 15 mm; cả nhóm đối xứng dời như nhau; chỉ nhận khi số lỗi quanh đó giảm và không loại nào tăng). `canDau`: đầu thanh vách đặt
  trước né lại bu lông đặt sau. Thân cột đổi độ xiên tại nút: bản mã chỉ bắt vào đoạn thanh cánh áp phẳng với nó. `kiemHet` bỏ qua các đoạn của cùng một thanh liền.
  NC111-32: 849 -> 0 chỗ chạm, 0 chỗ đầu bu lông cấn, không còn bu lông nào kẹp 1 lớp (bài thử giữ mức 0).
  Mối nối thanh cánh khi đổi tiết diện (`web/dung/noi_canh.js`, người dùng chốt kiểu N122): đoạn dưới kéo qua nút, khe 10 mm phía trên bản mã, 2 bản nối
  ngoài + 1 thép góc nối trong + tấm đệm bù chiều dày; thông số ở đoạn trên `m.noi` (`noi_tay` = người dùng sửa), chi tiết `kind: 'noi'`, bu lông `kind: 'noi'`.
  `datNoi` (đầu gỡ chạm) kéo đoạn dưới, `chotNoi` (cuối) tìm vị trí khe thấp nhất không vướng, 4 góc như nhau. `quaNut` / `khoangZ`: tại nút chỉ tính đoạn thật sự đi qua.
  Bu lông mỗi bên khe >= số trong bảng PDF của đoạn trên, tối thiểu 2 con mỗi cánh.
  1 hàng mà vướng bản mã hai nút thì tự xếp 2 HÀNG SO LE mỗi cánh (người dùng chốt), cánh b >= 150: `m.noi.g2` = hai đường đinh cách lưng (`HANG2`: 150 -> 55/110, 175 -> 60/130, 200 -> 60/150); đổi tay ở ô "Xếp bu lông".
  Thanh vách đã tựa thẳng lên cánh đỡ mà bị gộp vào bản mã lớp bên kia cánh: `tachLop` tách ra (`t.rieng`), chỉ khi bớt lỗi. Thanh chéo liền còn chạm ở góc lưng: `latLai` (trong `tuaCanh`) lật lưng cả thanh.
  Người dùng chốt: đoạn thanh cánh trên DỜI RA NGOÀI cho phẳng mặt trong như N122 (`phangTrong` trong `huong_canh.js`, làm khi gỡ chạm): `m.g` của thanh cánh không còn là b/2,
  luôn dùng `lungC` / `mepC` / `giuaC` (lưng / mép / tim cánh so với đường tim). Mốc ở CHÂN CỘT (người dùng chốt): đoạn chân giữ đường tim, độ dời CỘNG DỒN lên đỉnh (D111-55 tới 31 mm, NC111-32 tới 32,5 mm).
  Đầu thanh mặt cột ra theo (`raTheo`, `m.ra`). Nút gãy độ xiên: thanh xiên trên và dưới nút có bản mã riêng, bu lông thanh cánh cách đường gãy >= khoảng cách mép.
  Mã JS chuyển từ `src/*.py`; đổi quy tắc hướng cánh / bản mã phải sửa CẢ HAI bên.
  Thanh chéo vách nhiều đoạn (xuyên tâm) là MỘT thanh thẳng: lưng hai nửa cùng một phía (`daoLung` / `dao_lung`), `tuaCanh` dời cả thanh theo
  đường nối hai bu lông đầu (`dauKia`, `keoThang`), không xoay từng nửa.
  Chỗ hai thanh chéo vách giao nhau: 1 bu lông + tấm đệm 45x45 dày bằng khe (`giaoVach` trong `ban_ma.js`, người dùng chốt). Thanh chéo xuyên tâm là chỗ không xoay 90° giống hệt được.
  Chân cột sơ bộ (`web/dung/chan_cot.js`, người dùng yêu cầu "sơ bộ"): đầu dưới đoạn thanh cánh thấp nhất ở mỗi góc, cao độ bất kỳ (NC111-32: 20 m), có hay không có thanh xiên -> bản đế 450x450x40 + 4 lỗ neo Ø64 + 3 sườn d12 theo DT-02 của N122,
  bu lông = bảng PDF chia đôi 2 cánh so le, thanh xiên lùi ra bắt vào sườn (`luiChan`). Phần `kind: 'de'` (bản đế `ban_de`, sườn 2); sườn 1, 3 là gusset `chan`.
  Bảng "Chân cột" (nút "Chân cột…", hoặc nhấn bản đế): thông số riêng từng cột / từng chân ở `m.de_tay` của đoạn thanh cánh chân (phần khác mặc định `DE`; `tsChan`, `suaChan`), `co: false` = không dựng bản đế.
  Giao chữ X có thanh ngang: bản mã giữa kiểu 312 (`giua_x`), đầu thanh ngang cách tâm `GIUA_X`, thanh vách PHẢI bắt lên cánh thanh ngang (người dùng chốt), `khoa` giữ yên đầu thanh ngang đang đỡ.
  Bản mã nút thanh cánh rộng ~1,7 b, dày >= 8 khi thanh cánh b >= 100 (`noi_rong`; `gon` = thu lại vì vướng). `dauTrong` = đầu thanh không có bu lông (phải = 0).
  Thanh nhiều đoạn chạy liền = MỘT thanh trên app (`thanhLien`, `hooks.lien`, `caThanh`): chọn, đổi tiết diện, lật, xóa cả thanh.
  Đóng gói: `cd app && npm install && npm run dong-goi` (cần `makensis`, ~3 phút) -> `app/ban_cai/DungCot3D-Cai-<bản>.exe` (~104 MB,
  không commit vì quá giới hạn 100 MB của GitHub); ra bản mới thì tăng `version` trong `app/package.json`.
  App Claude chặn tải `.exe` và phiên cloud không được tạo Releases: người dùng tải bộ cài ở GitHub Actions (`.github/workflows/dong-goi.yml`,
  tự chạy khi `app/package.json` đổi trên `main`; đóng gói + cài thử trên Windows, tải ở mục Artifacts).
  Kiểm: `node --test tests/*.test.mjs`; `node tools/build_standalone.mjs --dung && xvfb-run -a node tests/e2e/dung_cot.mjs [thư mục ảnh]`.

## Lệnh
```bash
bash tools/bvtc/build_n122.sh                   # dựng tăng dần + ghép + kiểm + HTML (--force: làm lại tất cả)
D=data/n122/BVTC_COT_N122-3230.dxf
python3 tools/bvtc/dt02.py $D out DT-01          # 1 tờ (5-10 s; DXF đã phân tích lưu ở out/.cache)
python3 tools/bvtc/check_dt02.py out/dt01_scene.json all      # bu lông + thép–thép + bản mã–thép (1 lần nạp)
python3 tools/bvtc/check_dt02.py out/dt01_scene.json clash    # thép–thép: phải "cặp chạm: 0"
python3 tools/bvtc/check_dt02.py out/dt01_scene.json plates   # bản mã–thép: phải "bản mã chạm thép: 0"
cp out/dt01_scene.json data/n122/dt01_scene.json
node tools/build_standalone.mjs data/n122/dt01_scene.json dist/N122_DT-01.html
python3 tools/bvtc/merge_segments.py out/dt02_scene.json out/dt01_scene.json data/n122/dt02_dt01_scene.json   # ghép DT-01 lên DT-02
node tools/build_standalone.mjs data/n122/dt02_dt01_scene.json dist/N122_DT-02+DT-01.html
node tools/shot.mjs dist/N122_DT-01.html <thư mục ảnh> '[{"tag":"tong","t":[0,0,5],"c":[9,-13,9]}]'
python3 tools/bvtc/render_regions.py $D <thư mục ảnh> ten,x0,y0,rong,cao   # cắt bản vẽ (toạ độ DXF)
python3 -m pytest -q
```
Sau khi sửa bộ dựng: chạy `build.py` và so `data/n122/*.json` với `git show HEAD:...` (members/bolts phải giữ
nguyên nếu không cố ý đổi) để không làm hỏng đoạn đã được duyệt.
Tiết kiệm: in tóm tắt (`brief.py`, `check ... all`), không in cả JSON; cắt ảnh bản vẽ vùng nhỏ; chạy lại đúng phần sửa.

## Hệ toạ độ mô hình
Mét; z = 0 tại đầu dưới thanh cánh (mặt trên bản đế); mặt trước y = −h(z). Độ sâu δ (mm) tính từ mặt phẳng qua
đường tim thanh cánh, dương ra ngoài: cánh thanh cánh δ 68..80 (HL150x12, g = 80). 4 mặt giống nhau xoay 90°.

## Quy tắc đã chốt với người dùng (chi tiết: `docs/THAM_KHAO_BVTC_N122.md`)
- Đọc mặt đứng: nét chiều dày KHUẤT → thanh TRONG (cánh còn lại chĩa vào), LIỀN → NGOÀI. Mặt cắt: LIỀN → chĩa LÊN.
- TRONG áp mặt trong thanh chủ/bản mã, NGOÀI áp mặt ngoài; thanh ép sát (cho phép ép vài mm), không thể hiện uốn.
- Bản mã tại thanh cánh áp mặt ngoài cánh. Thanh TRONG có bu lông qua cánh thanh cánh thì ốp mặt trong thanh cánh;
  khe với bản mã lấp bằng tấm đệm (khối "D", ký hiệu `nD.F_T`).
- Bản mã có số hiệu → lấy hình + lỗ từ hình chi tiết (khớp xoay/lật). Bản hàn vuông góc (DT-02 bản 419) chĩa RA NGOÀI.
- Đầu thanh = nét đầu thanh vẽ rõ; nếu khuất thì = bu lông ngoài cùng trên đường đinh + 25/30/40 (M16/20/24).
- Thanh giằng vách: tựa trên/dưới cánh ngang thanh mặt cột; cánh ngang **bẻ cục bộ** thành nằm ngang tại chỗ bắt.
  Tim bu lông cách đầu ngoài thanh ngang 55, chạm thì tăng 5 mm/lần; góc thừa thì vát.
- Vách giao nhau: thanh chĩa LÊN đặt trên thanh chủ, chĩa XUỐNG đặt sát mép dưới.
- DT-01 đặt trên DT-02 (không bản đế); đỉnh DT-01 thanh cánh uốn thẳng đứng, bản mã DN-02 bẻ góc; bu lông đứng xỏ từ dưới lên.
- DN-02: 2 kiểu mặt (mặt có xà trước/sau); không dựng thanh xà; mối nối B-B lưng HL130x9 lùi 3 mm (tấm d3 ngoài).
- Chạm còn lại: vát TAM GIÁC góc mép cánh (bội 5 mm, vừa đủ, không vát vuông/chữ nhật), giữ khoảng cách bu lông tới
  mép cắt; có thể vát cánh thanh kia; không được thì dời bu lông + đầu thanh dọc trục. Bản vẽ không ghi -> "ĐỀ XUẤT".
- Kiểm cả đầu / đai ốc / thân bu lông cấn thép (check_dt02 ... all); bước hoàn thiện: tools/bvtc/hoan_thien.py.
- 3 thanh giao nhau: ít nhất 1 thanh chạy thẳng (DT-02 nút giữa: thanh xiên dừng ở bản mã -> thanh ngang liền).
- Vát góc thanh vách: ưu tiên khe 10 mm nếu đạt bằng vát tam giác hợp lệ, không thì 5 / 0. Vát góc cột tính lại sau
  khi ghép 2 kiểu mặt.
- Xà X2 (tools/bvtc/xa.py): 3 cao độ, lưng mặt xà +-1025; lỗ chỉ qua 1 lớp = bu lông M20 treo (chuỗi sứ / đỡ lèo).
- Phần xà dựng sau: bỏ thanh xiên/chống của xà; giữ thanh ngang mặt cột đủ dài + bản mã có tai (lỗ chờ).
- DN-01 thay phần trùng trên mối nối A-A của DN-02, trừ thanh 214 (L80x6) và 234 (L70x6) giữ theo DN-02.
