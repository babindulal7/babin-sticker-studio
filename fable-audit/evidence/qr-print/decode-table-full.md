# Full QR decode table (main f621d49, built app at :4400, A4 sheet, white labels, `codeOnSmallLabels` on)

Decoded with jsQR from a screenshot of each label in the print document. Module size and quiet zone are measured in the print document DOM (mm at 96 px/in). Quiet zone = narrowest white band around the squares, in modules.

| Template | Size mm | Case | SKU on label | Expected payload | Decoded payload | Modules | Module mm | Quiet zone (modules) | Verdict |
|---|---|---|---|---|---|---:|---:|---:|---|
| t1 | 32x10 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.2827 | 2.24 | PASS |
| t1 | 32x10 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-plain | `URL-FX3-01` | `URL-FX3-01` | `URL-FX3-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-ampersand | `U&R/L #1%` | `U&R/L #1%` | `U&R/L #1%` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-unicode | `ÜRL-Ω-02` | `ÜRL-Ω-02` | `ÜRL-Ω-02` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 29 | 0.2827 | 2.24 | PASS |
| t1 | 32x10 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.3904 | 1.62 | PASS |
| t1 | 32x10 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.3904 | 1.62 | PASS |
| t1l | 45x15 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.3404 | 2.34 | PASS |
| t1l | 45x15 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-plain | `URL-FX3-01` | `URL-FX3-01` | `URL-FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-ampersand | `U&R/L #1%` | `U&R/L #1%` | `U&R/L #1%` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-unicode | `ÜRL-Ω-02` | `ÜRL-Ω-02` | `ÜRL-Ω-02` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 29 | 0.3404 | 2.34 | PASS |
| t1l | 45x15 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.4292 | 2.86 | PASS |
| t1l | 45x15 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.4292 | 2.86 | PASS |
| t2 | 38x19 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.3969 | 3.02 | PASS |
| t2 | 38x19 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-plain | `URL-FX3-01` | `URL-FX3-01` | `URL-FX3-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-ampersand | `U&R/L #1%` | `U&R/L #1%` | `U&R/L #1%` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-unicode | `ÜRL-Ω-02` | `ÜRL-Ω-02` | `ÜRL-Ω-02` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 29 | 0.3969 | 3.02 | PASS |
| t2 | 38x19 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.5481 | 2.19 | PASS |
| t2 | 38x19 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.5481 | 2.19 | PASS |
| t2x | 51x25 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.3169 | 4.78 | PASS |
| t2x | 51x25 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.2655 | 4.52 | PASS |
| t2x | 51x25 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.2655 | 4.52 | PASS |
| t2x | 51x25 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.2518 | 4.76 | PASS |
| t2x | 51x25 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.2518 | 4.76 | PASS |
| t2x | 51x25 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.3929 | 5.05 | PASS |
| t2x | 51x25 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.3929 | 5.05 | PASS |
| t2l | 45x25 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.287 | 4.18 | PASS |
| t2l | 45x25 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.252 | 4.76 | PASS |
| t2l | 45x25 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.252 | 4.76 | PASS |
| t2l | 45x25 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.2518 | 4.76 | PASS |
| t2l | 45x25 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.2518 | 4.76 | PASS |
| t2l | 45x25 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.3618 | 4.31 | PASS |
| t2l | 45x25 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.3618 | 4.31 | PASS |
| tc | 98x15 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.3404 | 2.34 | PASS |
| tc | 98x15 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-plain | `URL-FX3-01` | `URL-FX3-01` | `URL-FX3-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-ampersand | `U&R/L #1%` | `U&R/L #1%` | `U&R/L #1%` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-unicode | `ÜRL-Ω-02` | `ÜRL-Ω-02` | `ÜRL-Ω-02` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 29 | 0.3404 | 2.34 | PASS |
| tc | 98x15 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.4292 | 2.86 | PASS |
| tc | 98x15 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.4292 | 2.86 | PASS |
| t2m | 62x29 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.381 | 5.15 | PASS |
| t2m | 62x29 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.3224 | 4.72 | PASS |
| t2m | 62x29 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.3224 | 4.72 | PASS |
| t2m | 62x29 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.2924 | 5.1 | PASS |
| t2m | 62x29 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.2924 | 5.1 | PASS |
| t2m | 62x29 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.5029 | 4.38 | PASS |
| t2m | 62x29 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.5029 | 4.38 | PASS |
| t3 | 70x30 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.4416 | 4.71 | PASS |
| t3 | 70x30 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.3737 | 4.21 | PASS |
| t3 | 70x30 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.3737 | 4.21 | PASS |
| t3 | 70x30 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.3389 | 4.54 | PASS |
| t3 | 70x30 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.3389 | 4.54 | PASS |
| t3 | 70x30 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.5829 | 4.06 | PASS |
| t3 | 70x30 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.5829 | 4.06 | PASS |
| t4 | 100x45 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | leading-zeros | `000123` | `000123` | `000123` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.9734 | 4.23 | PASS |
| t4 | 100x45 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.7923 | 4.51 | PASS |
| t4 | 100x45 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.7923 | 4.51 | PASS |
| t4 | 100x45 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.7249 | 4.65 | PASS |
| t4 | 100x45 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.7249 | 4.65 | PASS |
| t4 | 100x45 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 1.1748 | 5.02 | PASS |
| t4 | 100x45 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 1.1748 | 5.02 | PASS |
| tsq | 40x40 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.4446 | 4.7 | PASS |
| tsq | 40x40 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.3762 | 4.19 | PASS |
| tsq | 40x40 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.3762 | 4.19 | PASS |
| tsq | 40x40 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.3412 | 4.51 | PASS |
| tsq | 40x40 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.3412 | 4.51 | PASS |
| tsq | 40x40 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.5869 | 4.04 | PASS |
| tsq | 40x40 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.5869 | 4.04 | PASS |
| tcr | 30x30 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.4203 | 4.85 | PASS |
| tcr | 30x30 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.3556 | 4.37 | PASS |
| tcr | 30x30 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.3556 | 4.37 | PASS |
| tcr | 30x30 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.3226 | 4.72 | PASS |
| tcr | 30x30 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.3226 | 4.72 | PASS |
| tcr | 30x30 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.5548 | 4.16 | PASS |
| tcr | 30x30 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.5548 | 4.16 | PASS |
| tov | 51x25 | plain | `CAM-FX3-01` | `CAM-FX3-01` | `CAM-FX3-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | leading-zeros | `000123` | `000123` | `000123` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | mixed-case | `Cam-Fx3-01a` | `Cam-Fx3-01a` | `Cam-Fx3-01a` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | ampersand | `A&B-01` | `A&B-01` | `A&B-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | spaces | `CAM FX3 01` | `CAM FX3 01` | `CAM FX3 01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | slash | `CAM/FX3/01` | `CAM/FX3/01` | `CAM/FX3/01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | hash | `CAM#FX3-01` | `CAM#FX3-01` | `CAM#FX3-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | percent | `CAM%20FX3` | `CAM%20FX3` | `CAM%20FX3` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | unicode | `CÁM-Ω-01` | `CÁM-Ω-01` | `CÁM-Ω-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | 40-char | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | `LGT-APUTURE-600D-PRO-KIT-BARNDOORS-00000` | 29 | 0.3571 | 4.36 | PASS |
| tov | 51x25 | padded-spaces | `  PAD-01  ` | `PAD-01` | `PAD-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | url-plain | `URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-FX3-01` | 37 | 0.2992 | 4.01 | PASS |
| tov | 51x25 | url-ampersand | `U&R/L #1%` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=U%26R%2FL+%231%25` | 37 | 0.2992 | 4.01 | PASS |
| tov | 51x25 | url-unicode | `ÜRL-Ω-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | `https://babinrentals.com/products/sony-fx3-cinema-camera?ref=shelf&sku=%C3%9CRL-%CE%A9-02` | 41 | 0.27 | 4.44 | PASS |
| tov | 51x25 | url-40-char | `URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | `https://babinrentals.com/products/sony-fx3-cinema-camera?sku=URL-APUTURE-600D-PRO-KIT-BARNDOORS-00001` | 41 | 0.27 | 4.44 | PASS |
| tov | 51x25 | url-invalid | `BADURL-01` | `BADURL-01` | `BADURL-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | url-other-origin | `EVIL-01` | `EVIL-01` | `EVIL-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | url-items-route | `ITEMS-01` | `ITEMS-01` | `ITEMS-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | url-http | `HTTP-01` | `HTTP-01` | `HTTP-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | numbered | `NUM-FX6-01` | `NUM-FX6-01` | `NUM-FX6-01` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | numbered | `NUM-FX6-02` | `NUM-FX6-02` | `NUM-FX6-02` | 21 | 0.4428 | 4.71 | PASS |
| tov | 51x25 | numbered | `NUM-FX6-03` | `NUM-FX6-03` | `NUM-FX6-03` | 21 | 0.4428 | 4.71 | PASS |
