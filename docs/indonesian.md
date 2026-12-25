# Writing the Indonesian text

For everybody who translates or edits an `id.po` file or an `id.json` file. [CONTRIBUTING.md](../CONTRIBUTING.md#translate) explains how passages work. [Episode 2](../content/episodes/02-grouping/id.po) is the sample to compare your text with.

## The voice

A friendly senior developer explains something to a friend across the table. Explanations and colleagues sound the same. The owner's example sets the tone: "Bayangin kedai kopi kecil yang nyatet semua pesanan di buku tulis."

1. **Read the passage, look away, and say it in Indonesian.** Then compare the facts. Don't follow the English word order.
2. **Say exactly as much about SQL as the English does.** No extra explanation, no missing condition, no stronger claim.
3. **Casual, but clear.** No _gue/lo_, no emoji, no fillers such as _nih_, _dong_ or _guys_, and no jokes that the English doesn't have. _Ya_ is fine in a message from a colleague.
4. **An everyday comparison may change a detail** if it feels foreign, as long as it makes the same point.

| English | Stiff or literal | Good |
| --- | --- | --- |
| Postgres won't guess, so you get an error. | Postgres tidak akan menebak, sehingga Anda mendapatkan sebuah error. | Postgres nggak mau nebak, jadi kamu dapat error. |
| Sort the finished rows. | Lakukan pengurutan pada baris yang telah selesai. | Urutin baris yang udah jadi. |
| Three friends split a lunch of Rp 100.000. | Tiga teman membagi sebuah makan siang seharga Rp 100.000. | Tiga orang teman patungan makan siang Rp 100.000. |
| Both sides are integers, so Postgres cuts off the fraction without telling you. | Kedua sisi adalah integer, di mana Postgres memotong pecahan tanpa memberi tahu Anda. | Dua-duanya integer, jadi Postgres motong pecahannya tanpa bilang-bilang. |

Watch out for _adalah_, _yang mana_, _di mana_ outside a question, _sebuah/suatu_, _oleh_, _melakukan_ + noun, and _untuk_ + verb. They are usually a sign that the sentence is still English.

**Pronouns.** The reader is _kamu_ or _-mu_, never _Anda_. A colleague who writes a message says _aku_ or _kita_. The question of an episode, which the menu shows under the title, and the text of a button never use _aku_ or _-ku_. Ask directly, challenge the reader, or say _kamu_: "Sanggup beresin tiga tiket terakhir tanpa panduan?", "Cetak struk". Indonesian has one word for "he" and "she", so _dia_ works for every colleague.

## Spelling

One spelling per word, in every file.

| Use | Not | |
| --- | --- | --- |
| nggak, udah, belum | enggak, gak, tidak, sudah | |
| kalau, tapi, bakal | kalo, jika, tetapi, namun, akan | |
| gimana, kenapa, kayak | bagaimana, mengapa, kaya, seperti | |
| cuma, aja, pakai, tahu | hanya, saja, pake, tau | |
| soalnya, makanya, jadi, karena | oleh karena itu, sehingga | |
| buat | untuk | _Untuk_ is allowed where _buat_ could mean "make". |
| bisa | dapat | _Dapat_ only means "get". |
| dengan, bareng | sama | _Sama_ is for "the same". As "with", only where nobody can misread it. |
| benar, dalam, ingat | bener, dalem, inget | Base words keep their dictionary spelling. |
| benar-benar jalan; Postgres beneran | sungguhan | "Really" before a verb is _benar-benar_. "A real …" after a noun is _beneran_. |
| terus | lalu | As "then". _Yang lalu_ and _bulan lalu_ stay. |
| supaya | biar | As "so that". _Biar_ only means "let": "Biar Postgres yang ngitung." |
| kalau begitu, bisa begitu | kalau gitu, bisa gitu | _Kayak gitu_ is fine. |
| minimal, tiap, dibuat, kelewat | paling nggak, setiap, dibikin, kelewatan | _Bikin_ is fine as the active verb. |
| terhapus, tersimpan, terbuka | kehapus, kesimpan, kebuka | Kept: kepakai, ketahuan, ketahan, ketemu, kejadian. |

**Verbs** drop _me-_ and take _-in_ instead of _-kan_ or _-i_: nyari, ngitung, ngubah, jalanin, tampilin, urutin, dikelompokin. _Nyatet_ and _nyimpen_ keep the spoken _e_, their passives don't: dicatat, disimpan.

**English words** get a hyphen before and after: nge-join, nge-filter, di-index, di-commit, query-nya, database-nya, browser-mu. They never take _-in_ (di-filter, not difilterin). Words with an Indonesian spelling get no hyphen: tabelnya, aliasnya, kodemu, totalin. _Email_ counts as Indonesian (emailnya, emailmu). Don't attach anything to code. Write "hasil `SELECT`", not "`SELECT`-nya".

**Yes/no questions** end in _nggak_: "Stoknya berkurang nggak?" Inside a sentence it is _atau nggak_: "`IS NULL` nanya selnya kosong atau nggak." Don't start them with _apa_ or _apakah_.

## What stays as it is

- SQL, table and column names, code, error messages from Postgres, and values such as `paid`.
- Names of people, Kedai, products and channels (`#general`).
- Markup: `code`, `{ep:id}`, links, and the English name in `[[term]]`. Add a label where the Indonesian word differs: `[[clause|klausa]]`. Lists stay lists, and quotes stay straight.

**Numbers.** Amounts stay as they are: Rp 250.000. Thousands get a dot (8,000 orders → 8.000 pesanan). Decimals keep the point where they show what SQL, JavaScript or a measurement returned (62.5K, 0.012 ms), and get a comma elsewhere (0,5%). Outside code, "10 million" is "10 juta".

**Times.** 24 hours with a dot: "Monday, 9:05 AM" → "Senin, 09.05", "3:40 PM" → "15.40". In a sentence, "jam 2 pagi" is fine. "month 9" → "bulan ke-9".

## Titles, tabs, hints

- **Titles** are short and in sentence case. An instruction has no _me-_: "Turn rows into groups" → "Ubah baris jadi grup".
- **Tabs and steps** sit in a narrow row. Stay close to the length of the English. Clause names (`FROM`, `HAVING`) stay.
- **Goals** start with a verb, without _me-_ or _ng-_ like the titles: "Totalin baris per grup", "Pilih tipe kolom yang tepat".
- **Wrong options** must sound as sure and as natural as the right one, and be about as long.
- **Hints** never give the answer. If the English ends in a question, so does the Indonesian.
- **Hidden datasets** are described after a sentence about the second dataset, so start with "Di situ …".
- **Links to documentation** are translated, although the page behind them is in English.

## Terms

The test is what you would hear in an Indonesian development team. If a word is also an SQL keyword or the name readers will search for in the manual, it usually stays English.

| English | Indonesian | Note |
| --- | --- | --- |
| query, join, index, constraint, transaction, lock, deadlock, schema, view, role, policy, default, error | the same | _Transaksi_ is a sale in the shop. |
| primary key, foreign key, bind parameter, SQL injection, fan-out, upsert, outbox, CTE, subquery, row lock, isolation level, snapshot, connection pooler, embedding | the same | |
| aggregate, window function, window, partition, frame, bucket | the same | "fungsi aggregate" in titles. `bucket` is also a column in episode 2. |
| plan, planner, sequential scan, index scan, partial index, vacuum, dead tuple | the same | dead row → baris mati, row version → versi baris, estimate → perkiraan |
| page (8 KB) | page | _Halaman_ is a page on a website or in a list. |
| commit, rollback, deploy, backfill, backup, restore, retry, crash, worker, job queue | the same | di-commit, di-restore |
| parent, child, object, response, script, background | the same | parent-nya, child-nya, script-nya |
| to lock; to block | nge-lock, di-lock; nahan | not _ngunci_, not _ngeblokir_ |
| service | layanan | |
| table, row, column, cell | tabel, baris, kolom, sel | A line of code is "baris kode". |
| clause, alias, function, type, value | klausa, alias, fungsi, tipe, nilai | |
| statement | perintah | |
| condition | syarat | not _kondisi_ |
| migration | migrasi | |
| rule | aturan | |
| group, to group | grup, ngelompokin | dikelompokin, not _kelompok_ as a noun |
| to filter; to drop rows | nge-filter; ngebuang | |
| to delete; to drop a table or column | ngehapus; nge-drop | Keep `DELETE` and `DROP` apart. |
| to sort, order of rows | ngurutin, urutan | |
| to join; a match | nge-join; pasangan, baris yang cocok | |
| to run; to evaluate | jalanin (a query runs: jalan); ngerjain | |
| to return | ngasih, hasilnya | In tasks, "Return …" → "Tampilin …". |
| sum, total | total, totalin | Never _jumlah_ alone, it can mean both. _Ngejumlahin_ only where the sentence needs an active verb. |
| count, number of | jumlah + noun, ngitung | jumlah baris, jumlah pesanan |
| running total, grand total, average | total berjalan, total keseluruhan, rata-rata | |
| integer, whole number, fraction, decimal | integer, bilangan bulat, pecahan, desimal | |
| unknown, true, false | unknown, true, false | The three results of a condition. A _value_ that nobody knows is "nggak diketahui". In everyday comparisons: nggak tahu. |
| blank cell | sel kosong | It holds `NULL`. An empty text is "teks kosong". |
| user; customer | user; pelanggan | |
| order; bean | pesanan; kopi, biji kopi | _Biji kopi_ only for what Maya buys. |
| money collected; revenue | uang masuk; pendapatan, omzet | |
| receipt, parcel or shipment, bag or pack, stock, warehouse | struk, paket, bungkus, stok, gudang | roastery stays |
| tie; current row; round (of a recursion) | seri; baris yang lagi dihitung; putaran | |
| to claim a job; guard; outage | ngambil job; penjaga; toko down | |
| coffee shop; coffee stall | toko kopi; kedai kopi | Kedai, the shop in the story, is a _toko kopi_. Its name is also the everyday word for a stall, so check that nobody can read a sentence with it wrongly. |

## Phrases that come back

| English | Indonesian |
| --- | --- |
| Check yourself · Your turn | Cek pemahamanmu · Giliranmu |
| Guess first. · Show the result | Tebak dulu. · Lihat hasilnya |
| What comes back? · How many rows does this return? | Hasilnya apa? · Query ini hasilnya berapa baris? |
| What does Postgres say? | Kata Postgres apa? |
| Try it · Try it yourself | Coba · Coba sendiri |
| You write the whole query. | Seluruh query-nya kamu tulis sendiri. |
| In TypeScript · Read more | Di TypeScript · Baca lebih lanjut |
| Question · Drill · Practice (the page) | Soal · Latihan · halaman Latihan |
| Stamp · second dataset | Stempel · dataset kedua |
| On the tab · Tab paid (technical debt) | Utang dicatat · Utang lunas |
| Right. · Not quite. · Almost. · Not yet. | Benar. · Kurang tepat. · Hampir. · Belum. |

Parts of the year: Warm-up → Pemanasan, The first day → Hari pertama, The first month → Bulan pertama, Busy days → Hari-hari sibuk, Ten million orders → Sepuluh juta pesanan, On your own → Jalan sendiri.

## Before you finish

Read the text aloud once. Then run `bun run translations <episode>`, for example with `grouping`. It must only say how many passages are translated, and list none. Also run `bun run test content/__tests__/indonesian.test.ts`, which checks the spelling and that the same English text has the same translation everywhere. Last, look at the page under `/id/` on a phone-sized screen.
