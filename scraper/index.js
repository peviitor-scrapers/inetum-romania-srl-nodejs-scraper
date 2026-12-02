/**
 * Scraper for INETUM ROMANIA S.R.L. -> peviitor.ro
 *
 * Source: https://www.inetum.com/en/careers
 *         (official careers page, server-rendered job list)
 *
 * GDPR-compliant: extracts ONLY the job title and the canonical employer URL,
 * plus optional non-personal fields that are clearly stated by the source
 * (location, work mode, contract type, technology tags). No job description
 * text is stored, no CVs, no candidate personal data.
 */

import fetch from "node-fetch";
import * as cheerio from "cheerio";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { validateAndGetCompany } from "./company.js";
import { querySOLR, upsertJobs, upsertCompany, deleteJobByUrl } from "./api.js";
import { generateJobsMarkdown } from "./markdown-generator.js";
import companyConfig from "./config/company.js";
import scraperConfig from "./config/scraper.js";

const COMPANY_CIF = companyConfig.id;
const JOB_BASE = scraperConfig.apiBase;
const LISTING_PATH = scraperConfig.listingPath;
const TARGET_COUNTRY = scraperConfig.country || "Romania";
const DEFAULT_LOCATION = scraperConfig.defaultLocation || "București";
const TIMEOUT = 20000;
const UA = "job_seeker_ro_spider";

const DRY_RUN =
  process.env.DRY_RUN === "1" || process.argv.includes("--dry-run");
const TEST_ONLY_ONE_PAGE = process.argv.includes("--test");

let COMPANY_NAME = companyConfig.company;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TAG_PATTERNS = [
  [/\bjava\b/i, "java"],
  [/\bjavascript\b/i, "javascript"],
  [/\btypescript\b/i, "typescript"],
  [/\bpython\b/i, "python"],
  [/\bc\+\+/i, "c++"],
  [/\bc#/i, "c#"],
  [/\b\.net\b/i, ".net"],
  [/\bgolang\b/i, "go"],
  [/\bgo\b/i, "go"],
  [/\bphp\b/i, "php"],
  [/\bruby\b/i, "ruby"],
  [/\bscala\b/i, "scala"],
  [/\bkotlin\b/i, "kotlin"],
  [/\bswift\b/i, "swift"],
  [/\breact\b/i, "react"],
  [/\bangular\b/i, "angular"],
  [/\bvue(\.js)?\b/i, "vue"],
  [/\bnode(\.js)?\b/i, "node"],
  [/\bspring\b/i, "spring"],
  [/\bhibernate\b/i, "hibernate"],
  [/\bmicroservices?\b/i, "microservices"],
  [/\brest\s+apis?\b/i, "rest"],
  [/\bgraphql\b/i, "graphql"],
  [/\baws\b/i, "aws"],
  [/\bazure\b/i, "azure"],
  [/\bgcp\b/i, "gcp"],
  [/\bcloud\b/i, "cloud"],
  [/\bdocker\b/i, "docker"],
  [/\bkubernetes\b/i, "kubernetes"],
  [/\bterraform\b/i, "terraform"],
  [/\bansible\b/i, "ansible"],
  [/\bjenkins\b/i, "jenkins"],
  [/\bgit\b/i, "git"],
  [/\bci\/cd\b/i, "ci/cd"],
  [/\bdevops\b/i, "devops"],
  [/\blinux\b/i, "linux"],
  [/\bsql\b/i, "sql"],
  [/\boracle\b/i, "oracle"],
  [/\bexadata\b/i, "exadata"],
  [/\bpostgres(ql)?\b/i, "postgresql"],
  [/\bmysql\b/i, "mysql"],
  [/\bmongodb\b/i, "mongodb"],
  [/\bnosql\b/i, "nosql"],
  [/\bkafka\b/i, "kafka"],
  [/\bspark\b/i, "spark"],
  [/\bhadoop\b/i, "hadoop"],
  [/\bairflow\b/i, "airflow"],
  [/\bsap\b/i, "sap"],
  [/\bsalesforce\b/i, "salesforce"],
  [/\bservicenow\b/i, "servicenow"],
  [/\bappian\b/i, "appian"],
  [/\bcamunda\b/i, "camunda"],
  [/\bcobol\b/i, "cobol"],
  [/\bmagento\b/i, "magento"],
  [/\bios\b/i, "ios"],
  [/\bandroid\b/i, "android"],
  [/\bflutter\b/i, "flutter"],
  [/\bpower\s*bi\b/i, "power bi"],
  [/\btableau\b/i, "tableau"],
  [/\bmachine\s+learning\b/i, "machine learning"],
  [/\bdata\s+science\b/i, "data science"],
  [/\bdata\s+engineer/i, "data engineering"],
  [/\bai\b/i, "ai"],
  [/\bagile\b/i, "agile"],
  [/\bscrum\b/i, "scrum"],
  [/\bkanban\b/i, "kanban"],
  [/\bjira\b/i, "jira"],
  [/\bqa\b/i, "qa"],
  [/\bautomation\b/i, "automation"],
  [/\bselenium\b/i, "selenium"],
  [/\bplaywright\b/i, "playwright"],
  [/\bcypress\b/i, "cypress"],
  [/\bperformance\s+test(ing)?\b/i, "performance testing"],
  [/\bjmeter\b/i, "jmeter"],
  [/\bloadrunner\b/i, "loadrunner"],
  [/\bgatling\b/i, "gatling"],
  [/\bk6\b/i, "k6"],
  [/\bdynatrace\b/i, "dynatrace"],
  [/\bgrafana\b/i, "grafana"],
  [/\bappdynamics\b/i, "appdynamics"]
];

const ROMANIAN_CITIES = [
  "Bucharest", "București", "Bucureşti", "Bucuresti",
  "Cluj-Napoca", "Cluj Napoca", "Cluj", "Timișoara", "Timisoara",
  "Iași", "Iasi", "Brașov", "Braşov", "Brasov", "Constanța", "Constanta",
  "Craiova", "Bacău", "Bacau", "Sibiu", "Târgu Mureș", "Targu Mures",
  "Oradea", "Baia Mare", "Satu Mare", "Ploiești", "Ploiesti",
  "Pitești", "Pitesti", "Arad", "Galați", "Galati", "Brăila", "Braila",
  "Drobeta-Turnu Severin", "Râmnicu Vâlcea", "Ramnicu Valcea", "Buzău",
  "Buzau", "Botoșani", "Botosani", "Zalău", "Zalau", "Hunedoara", "Deva",
  "Suceava", "Bistrița", "Bistrita", "Tulcea", "Călărași", "Calarasi",
  "Giurgiu", "Alba Iulia", "Slatina", "Piatra Neamț", "Piatra Neamt",
  "Roman", "Dumbrăvița", "Dumbravita", "Voluntari", "Popești-Leordeni",
  "Popesti-Leordeni", "Chitila", "Mogoșoaia", "Mogosoaia", "Otopeni"
];

const CITY_SET = new Set(ROMANIAN_CITIES.map((c) => c.toLowerCase()));

function decodeHtml(value) {
  return cheerio.load(`<div>${value || ""}</div>`)("div").text().trim();
}

function canonicalUrl(raw) {
  try {
    const url = new URL(raw);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isValidJobUrl(url) {
  if (!url) return false;
  if (!url.startsWith(`${JOB_BASE}/global/en/careers/`)) return false;
  if (!url.endsWith(".html")) return false;
  return !/\/careers\.html$/.test(url);
}

function normalizeCity(value) {
  const city = String(value || "").trim();
  if (!city) return "";

  const fixes = {
    "bucharest": "București",
    "bucureşti": "București",
    "bucuresti": "București",
    "braşov": "Brașov",
    "brasov": "Brașov",
    "timişoara": "Timișoara",
    "timisoara": "Timișoara",
    "iaşi": "Iași",
    "iasi": "Iași",
    "constanţa": "Constanța",
    "constanta": "Constanța",
    "târgu mureş": "Târgu Mureș",
    "targu mures": "Târgu Mureș"
  };

  return fixes[city.toLowerCase()] || city;
}

function normalizeCountry(value) {
  const country = String(value || "").trim().toLowerCase();
  return country === "romania" || country === "românia";
}

/**
 * Extracts Romanian cities from a listing location such as
 * "Romania - Bucharest" or "Romania - Bucharest, Cluj-Napoca".
 */
export function extractLocation(rawLocation) {
  const raw = String(rawLocation || "").trim();
  if (!raw) return [];

  const withoutCountry = raw
    .replace(/^rom(a|â)nia\s*[-–—]\s*/i, "")
    .trim();

  const candidates = withoutCountry
    .split(/,|\s+\/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (!candidates.length) return [];

  const cities = candidates
    .map(normalizeCity)
    .filter((city) => CITY_SET.has(city.toLowerCase()));

  return [...new Set(cities)];
}

/**
 * Parses the server-rendered Inetum careers page.
 * Every vacancy is a [data-job-opening-id] element carrying country,
 * contract type and remote flags as data attributes.
 */
export function parseJobListing(html) {
  if (typeof html !== "string") return [];

  const $ = cheerio.load(html);
  const seen = new Set();
  const jobs = [];

  $("[data-job-opening-id]").each((_, element) => {
    const $el = $(element);
    const id = $el.attr("data-job-opening-id");
    const country = $el.attr("data-job-opening-country") || "";
    if (!id || !normalizeCountry(country)) return;

    const title = decodeHtml($el.find(".cmp-teaser__title").first().text());
    const rawLocation = decodeHtml($el.find(".cmp-teaser__location").first().text());
    const contractType = decodeHtml($el.find(".cmp-teaser__contract-type").first().text());
    const remoteFlag = String($el.attr("data-job-opening-remote") || "").toLowerCase() === "yes";
    const href = $el.find(".cmp-teaser__link").attr("href");
    if (!title || !href) return;

    const url = canonicalUrl(href.startsWith("http") ? href : `${JOB_BASE}${href}`);
    if (!isValidJobUrl(url) || seen.has(url)) return;

    seen.add(url);
    jobs.push({
      id,
      url,
      title,
      country: "Romania",
      location: extractLocation(rawLocation),
      contractType: contractType || undefined,
      remote: remoteFlag,
      workmode: remoteFlag ? "remote" : undefined
    });
  });

  return jobs;
}

export function detectWorkmode(text, remote = false) {
  if (remote) return "remote";
  const t = String(text || "").toLowerCase();
  if (/\bhybrid\b|\bhibrid\b/.test(t)) return "hybrid";
  if (/\bon-?site\b|\bat the office\b|\boffice[- ]based\b/.test(t)) return "on-site";
  if (/\bremote\b|\bwork from home\b/.test(t)) return "remote";
  return undefined;
}

export function extractTags(text) {
  const tags = TAG_PATTERNS.filter(([re]) => re.test(text)).map(([, tag]) => tag);
  return [...new Set(tags)].slice(0, 20);
}

/**
 * Isolates the job description column, avoiding navigation/footer text
 * (which would otherwise produce false-positive technology tags).
 */
export function extractDescription(html) {
  const $ = cheerio.load(html);
  const column = $(".columncontainer-80_20 .column").first();
  return decodeHtml(column.length ? column.text() : $("main").text()).replace(/\s+/g, " ").trim();
}

async function fetchListing() {
  const url = `${JOB_BASE}${LISTING_PATH}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" }
  });
  if (!res.ok) throw new Error(`Careers page error ${res.status}`);
  return res.text();
}

async function fetchJobDetails(url, remote = false, title = "") {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" }
    });
    if (!res.ok) return {};

    const html = await res.text();
    const description = extractDescription(html);
    const tagSource = description.split(/Additional Information|Benefits/i)[0];

    return {
      workmode: detectWorkmode(`${title} ${tagSource}`, remote),
      tags: extractTags(`${title} ${tagSource}`)
    };
  } catch (err) {
    console.log(`  Warning: could not fetch details for ${url}: ${err.message}`);
    return {};
  }
}

export async function scrapeAllListings(testOnlyOnePage = false) {
  const html = await fetchListing();
  let listings = parseJobListing(html);
  if (testOnlyOnePage) listings = listings.slice(0, 1);

  const allJobs = [];
  for (const listing of listings) {
    console.log(`  Fetching details: ${listing.url}`);
    const details = await fetchJobDetails(listing.url, listing.remote, listing.title);
    allJobs.push({
      url: listing.url,
      title: listing.title,
      location: listing.location.length ? listing.location : [DEFAULT_LOCATION],
      workmode: details.workmode || listing.workmode,
      tags: details.tags
    });
    await sleep(200);
  }

  console.log(`Total jobs collected: ${allJobs.length}`);
  return allJobs;
}

export function mapToJobModel(rawJob, cif, companyName = COMPANY_NAME) {
  const now = new Date().toISOString();

  const job = {
    url: rawJob.url,
    title: rawJob.title,
    company: companyName,
    cif,
    location: rawJob.location?.length ? rawJob.location : undefined,
    tags: rawJob.tags?.length ? rawJob.tags : undefined,
    workmode: rawJob.workmode || undefined,
    date: now,
    status: "scraped"
  };

  Object.keys(job).forEach((k) => job[k] === undefined && delete job[k]);
  return job;
}

export function transformJobsForSOLR(payload) {
  const normalizeWorkmode = (wm) => {
    if (!wm) return undefined;
    const lower = String(wm).toLowerCase();
    if (lower.includes("remote")) return "remote";
    if (lower.includes("office") || lower.includes("on-site") || lower.includes("site")) {
      return "on-site";
    }
    return "hybrid";
  };

  const normalizeTags = (tags) =>
    [...new Set((tags || [])
      .map((t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim())
      .filter(Boolean))].slice(0, 20);

  return {
    ...payload,
    company: payload.company?.toUpperCase(),
    jobs: (payload.jobs || []).map((job) => {
      const validLocations = (job.location || [])
        .map(normalizeCity)
        .filter((loc) => {
          const lower = loc.toLowerCase().trim();
          if (lower === "romania" || lower === "românia") return true;
          return CITY_SET.has(lower);
        })
        .map((loc) => (loc.toLowerCase() === "romania" ? "România" : loc));

      return {
        ...job,
        location: validLocations.length ? validLocations : ["România"],
        tags: job.tags?.length ? normalizeTags(job.tags) : undefined,
        workmode: normalizeWorkmode(job.workmode)
      };
    })
  };
}

function loadState() {
  const file = path.join("data", "state.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return { last_run: null };
  }
}

function saveState(state) {
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(
    path.join("data", "state.json"),
    JSON.stringify(state, null, 2),
    "utf-8"
  );
}

function appendUploaded(urls) {
  if (!urls.length) return;
  fs.mkdirSync("data", { recursive: true });
  fs.appendFileSync(
    path.join("data", "uploaded_urls.txt"),
    urls.map((u) => `${u}\n`).join(""),
    "utf-8"
  );
}

async function main() {
  try {
    const state = loadState();

    console.log("=== Step 1: Get existing jobs from SOLR ===");
    const existingResult = DRY_RUN
      ? { numFound: 0, docs: [] }
      : await querySOLR(COMPANY_CIF);
    const existingUrls = new Set(existingResult.docs.map((d) => d.url).filter(Boolean));
    console.log(`Found ${existingResult.numFound} existing jobs in SOLR`);

    console.log("\n=== Step 2: Validate company via ANAF ===");
    const { company, cif, address, status } = await validateAndGetCompany();
    COMPANY_NAME = company;

    if (status === "inactive") {
      console.log("Company is INACTIVE — stopping without uploading.");
      return;
    }

    if (!DRY_RUN) {
      try {
        await upsertCompany({
          id: cif,
          company,
          brand: companyConfig.brand || undefined,
          status: "activ",
          location: address ? [address] : companyConfig.location,
          website: companyConfig.website,
          career: companyConfig.career,
          lastScraped: new Date().toISOString().split("T")[0]
        });
      } catch (err) {
        console.log(`Note: could not upsert company: ${err.message}`);
      }
    }

    console.log("\n=== Step 3: Scrape Inetum careers ===");
    const rawJobs = await scrapeAllListings(TEST_ONLY_ONE_PAGE);
    const jobs = rawJobs.map((job) => mapToJobModel(job, cif));

    const payload = transformJobsForSOLR({
      source: "www.inetum.com",
      scrapedAt: new Date().toISOString(),
      company: COMPANY_NAME,
      cif,
      jobs
    });

    fs.mkdirSync("scraper", { recursive: true });
    fs.writeFileSync("scraper/jobs.json", JSON.stringify(payload, null, 2), "utf-8");
    console.log(`Saved scraper/jobs.json (${payload.jobs.length} jobs)`);

    const companyData = {
      id: cif,
      company: payload.company,
      brand: companyConfig.brand || undefined,
      status: "activ",
      location: address ? [address] : companyConfig.location,
      website: companyConfig.website,
      career: companyConfig.career,
      lastScraped: new Date().toISOString().split("T")[0]
    };

    const markdown = generateJobsMarkdown(companyData, payload.jobs);
    fs.mkdirSync("docs", { recursive: true });
    fs.writeFileSync("docs/jobs.md", markdown, "utf-8");
    fs.copyFileSync("scraper/config/company.json", "docs/company.json");
    console.log("Saved docs/jobs.md and docs/company.json");

    let uploaded = 0;
    if (DRY_RUN) {
      console.log("\n=== Step 4: DRY RUN — upload skipped ===");
    } else {
      console.log("\n=== Step 4: Upload jobs ===");
      await upsertJobs(payload.jobs);
      uploaded = payload.jobs.length;
      appendUploaded(payload.jobs.map((j) => j.url));

      const scrapedUrls = new Set(payload.jobs.map((j) => j.url));
      const staleUrls = [...existingUrls].filter((url) => !scrapedUrls.has(url));

      if (staleUrls.length) {
        console.log(`\n=== Step 4.5: Delete ${staleUrls.length} stale job(s) ===`);
        for (const url of staleUrls) {
          try {
            console.log(`  Deleting: ${url}`);
            await deleteJobByUrl(url);
          } catch (err) {
            console.warn(`  Failed to delete ${url}: ${err.message}`);
          }
        }
      } else {
        console.log("No stale jobs to delete.");
      }
    }

    console.log("\n=== Step 5: Summary ===");
    const finalResult = DRY_RUN
      ? { numFound: payload.jobs.length }
      : await querySOLR(COMPANY_CIF);
    console.log(`Fetched: ${rawJobs.length}`);
    console.log(`Uploaded: ${uploaded}`);
    console.log(`In SOLR after run: ${finalResult.numFound}`);
    console.log(`Dry run: ${DRY_RUN}`);

    saveState({
      ...state,
      last_run: new Date().toISOString(),
      fetched: rawJobs.length,
      uploaded,
      dry_run: DRY_RUN
    });

    console.log("\n=== DONE ===");
  } catch (err) {
    console.error("Scraper failed:", err);
    process.exit(1);
  }
}

export { fetchJobDetails, isValidJobUrl, canonicalUrl, normalizeCity };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
