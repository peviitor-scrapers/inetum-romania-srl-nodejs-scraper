# job_seeker_ro_spider

**job_seeker_ro_spider** — scraper pentru job-urile INETUM ROMANIA S.R.L. din România.

Extrage anunțurile din pagina oficială de cariere [INETUM Careers](https://www.inetum.com/en/careers) și le publică în [peviitor.ro](https://peviitor.ro) prin API-ul Peviitor.

> **🌱 Derived scraper.** Acest repo a fost derivat din [EPAM template](https://github.com/sebiboga/epam-systems-international-srl-nodejs-scraper). Identitatea companiei trăiește în `scraper/config/company.json`.

## Identificare

Toate request-urile HTTP folosesc User-Agent-ul:

```
job_seeker_ro_spider
```

## Ce face

1. **Validează compania** — interoghează API-ul public ANAF ([demoanaf.ro](https://demoanaf.ro), cu fallback pe [cuiscan.ro](https://cuiscan.ro)) după CIF-ul INETUM (21651958) și verifică:
   - Denumirea oficială: INETUM ROMANIA S.R.L.
   - Status: activ/inactiv/radiat
   - Adresa completă din registrul comerțului
2. **Cross-validează cu Peviitor** — verifică existența companiei în API-ul Peviitor
3. **Scrape-uiește job-urile** — citește `/en/careers` (lista server-rendered), apoi extrage din fiecare pagină `/global/en/careers/<uuid>.html` descrierea, workmode-ul și tag-urile tehnice
4. **Transformă datele** — normalizează locațiile (doar orașe românești), tag-urile (lowercase), workmode-ul (remote/on-site/hybrid)
5. **Stochează în Peviitor** — upsert prin API-ul Peviitor (job-uri și date companie)
6. **Generează jobs.md** — fișier markdown cu informații companie + toate job-urile curente

## API-uri folosite

| API | URL | Autentificare |
|---|---|---|
| Inetum careers page | `https://www.inetum.com/en/careers` | Public (HTML) |
| Inetum job pages | `https://www.inetum.com/global/en/careers/<uuid>.html` | Public (HTML) |
| ANAF (demoanaf) | `https://demoanaf.ro/api/...` | Public |
| ANAF fallback (CUIScan) | `https://cuiscan.ro/api.php?action=company&cui=CIF` | Public |
| Peviitor | `https://api.peviitor.ro/v1/` | Public |

## Robots.txt

Inetum [robots.txt](https://www.inetum.com/robots.txt) nu conține un grup `User-agent: *`; blochează doar o listă explicită de boți AI (CCBot, Scrapy, FirecrawlAgent etc.) cu `Disallow: /`. Scraperul folosește User-Agent-ul `job_seeker_ro_spider`, care nu apare în listă, și citește doar pagina de cariere și paginile de job.

Scraper-ul folosește rate limiting (200 ms între paginile de job) și un singur User-Agent identificabil.

Pentru analiza completă, vezi [ai/ROBOTS.md](../ai/ROBOTS.md).
