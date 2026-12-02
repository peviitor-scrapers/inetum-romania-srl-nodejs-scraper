# Robots.txt Analysis — Inetum Careers

Sursa: https://www.inetum.com/robots.txt

## Reguli relevante

`robots.txt` nu are un grup `User-agent: *`. Singurul grup existent enumeră boți AI și crawlers cunoscuți și le blochează complet:

```
User-Agent: CCBot
User-Agent: Meta-ExternalAgent
User-Agent: Scrapy
User-Agent: FirecrawlAgent
...
Disallow: /
DisallowAITraining: /
```

## Interpretare

| Cale | Accesibil pentru `job_seeker_ro_spider`? | Ce conține |
|---|---|---|
| `/en/careers` | ✅ Da | Lista oficială, server-rendered, cu toate joburile |
| `/global/en/careers/<uuid>.html` | ✅ Da | Pagina unui job |
| `/global/en/careers.html` | ✅ Da | Indexul secțiunii Careers |

`job_seeker_ro_spider` nu este enumerat în grupul de boți blocați, deci regulile îi permit accesul. Scraper-ul folosește doar pagina de cariere și paginile de job, cu 200 ms delay între cereri.

**Concluzie**: Risc minim — căile folosite sunt permise implicit pentru User-Agent-ul nostru.
