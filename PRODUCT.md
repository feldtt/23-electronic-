# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Pembeli di Ciputat / Pamulang / Tangerang Selatan, kebanyakan dari HP. Dua kelompok: (1) sudah tahu barang yang dicari (mis. AC 1/2 PK, kulkas 2 pintu) dan tinggal bandingkan harga lalu tanya stok; (2) masih cari-cari dan tertarik cicilan DP 0%. Pekerjaan mereka: menemukan barang, yakin soal harga/garansi/biaya, lalu chat WhatsApp.

## Product Purpose
Situs 23 Electronic menjual AC, kulkas, mesin cuci, dan TV. Tidak ada keranjang atau checkout, sengaja: semua pembelian lewat WhatsApp, dengan alur seperti marketplace (cari, lihat produk, tanya stok). Sukses = pengunjung mengirim pesan WhatsApp.

## Positioning
Toko lokal Ciputat dengan jawaban cepat lewat WhatsApp, pengiriman hari yang sama (bisa), garansi sparepart + kompresor, dan cicilan DP 0%.

## Operating Context
Stok toko kecil, barang dikirim dari gudang: jangan janji "stok lengkap". Harga diisi terakhir sebelum publikasi; sampai itu produk menampilkan "Cek harga via WA". Konten Bahasa Indonesia. Situs statis Astro, hanya lokal, belum dipublikasikan.

## Capabilities and Constraints
- Sumber kebenaran: `mockup/toko-23/` (HTML statis); `src/pages` dan `public/` dihasilkan oleh `npm run import:mockup`.
- Header, footer, top bar, tombol WA melayang disuntik `assets/partials.js`; nomor WA `628111523239` aktif, jangan diubah sembarangan.
- Katalog di `content/products/*.json`; kartu produk dirender `scripts/render-products.mjs`.
- Cicilan: Indodana, Kredivo, Akulaku, AEON, YES Credit, Shopee PayLater; DP 0% dan selalu sebut admin flat Rp 200.000 di dekatnya; dokumen KTP + nomor HP aktif; persetujuan dari penyedia.
- Kirim hari ini di Ciputat "bisa", bukan "pasti".
- Format garansi: "X Tahun Sparepart + Y Tahun Kompresor".
- Alamat "Jl. Dewi Sartika, Ciputat" belum terverifikasi.

## Brand Commitments
Nama: 23 Electronic. Pemilik mengizinkan penggantian tampilan total, selama fakta produk benar dan WhatsApp tetap CTA utama. Headline terpilih: "AC, Kulkas & Mesin Cuci di Ciputat: Tanya Stok, Dijawab Cepat".

## Evidence on Hand
Foto produk di `mockup/toko-23/assets/uploads/`; katalog 10 AC, 6 kulkas, 18 mesin cuci, 24 TV. Foto toko, teknisi, dan beberapa kulkas masih placeholder. Review pelanggan asli ada (dikonfirmasi pemilik) tapi isi perlu dicek sebelum ditampilkan.

## Product Principles
1. Setiap layar mengarah ke satu pesan WhatsApp.
2. Info produk (nama, harga/“Cek harga”, stok, garansi) terlihat sebelum klik.
3. Janji hanya yang bisa ditepati: "bisa", bukan "pasti".
4. Mobile dulu; pembeli menelusuri dengan jempol.
5. Layanan service tetap ada tapi bukan fokus layar pertama.
