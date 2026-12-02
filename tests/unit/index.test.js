import { jest } from '@jest/globals';

const COMPANY_NAME = 'INETUM ROMANIA S.R.L.';
const COMPANY_CIF = '21651958';

const item = ({
  id = '622ac9da-9cc2-4f68-971b-8573fff27d20',
  country = 'Romania',
  remote = 'No',
  title = 'Performance Testing Engineer',
  location = 'Romania - Bucharest',
  contract = 'Open-ended contract'
} = {}) => `
  <div class="cmp-list__item">
    <div id="${id}" class="cmp-teaser joboverviewlist__item"
      data-job-opening-id="${id}"
      data-job-opening-country="${country}"
      data-job-opening-contract-type="${contract}"
      data-job-opening-remote="${remote}">
      <div class="cmp-teaser__content">
        <h2 class="cmp-teaser__title">${title}</h2>
        <div class="cmp-teaser__contract-type">${contract}</div>
        <div class="cmp-teaser__location">${location}</div>
        <a class="cmp-teaser__link" href="/global/en/careers/${id}.html">Read more</a>
      </div>
    </div>
  </div>`;

describe('index.js Component Tests', () => {
  let index;

  beforeAll(async () => {
    index = await import('../../scraper/index.js');
  });

  describe('transformJobsForSOLR', () => {
    it('should keep Romanian locations and fall back to România', () => {
      const payload = {
        jobs: [
          { url: 'https://test.com/1', title: 'Job 1', location: ['România'] },
          { url: 'https://test.com/2', title: 'Job 2', location: ['Bucharest'] },
          { url: 'https://test.com/3', title: 'Job 3', location: ['Bulgaria'] },
          { url: 'https://test.com/4', title: 'Job 4', location: ['București'] },
          { url: 'https://test.com/5', title: 'Job 5', location: [] }
        ]
      };

      const result = index.transformJobsForSOLR(payload);

      expect(result.jobs[0].location).toEqual(['România']);
      expect(result.jobs[1].location).toEqual(['București']);
      expect(result.jobs[2].location).toEqual(['România']);
      expect(result.jobs[3].location).toEqual(['București']);
      expect(result.jobs[4].location).toEqual(['România']);
    });

    it('should keep company uppercase', () => {
      const payload = {
        source: 'www.inetum.com',
        company: 'inetum romania s.r.l.',
        cif: COMPANY_CIF,
        jobs: [
          { url: 'https://test.com/1', title: 'Job 1', company: 'inetum', cif: COMPANY_CIF }
        ]
      };

      const result = index.transformJobsForSOLR(payload);

      expect(result.company).toBe('INETUM ROMANIA S.R.L.');
    });

    it('should normalize workmode values', () => {
      const payload = {
        jobs: [
          { url: 'https://test.com/1', title: 'Job 1', workmode: 'Remote' },
          { url: 'https://test.com/2', title: 'Job 2', workmode: 'ON-SITE' },
          { url: 'https://test.com/3', title: 'Job 3', workmode: 'Hybrid' },
          { url: 'https://test.com/4', title: 'Job 4', workmode: 'hybrid' }
        ]
      };

      const result = index.transformJobsForSOLR(payload);

      expect(result.jobs[0].workmode).toBe('remote');
      expect(result.jobs[1].workmode).toBe('on-site');
      expect(result.jobs[2].workmode).toBe('hybrid');
      expect(result.jobs[3].workmode).toBe('hybrid');
    });

    it('should normalize tags to lowercase and strip diacritics', () => {
      const payload = {
        jobs: [
          {
            url: 'https://test.com/1',
            title: 'Job 1',
            tags: ['Java', 'C++', 'Testare Automată', 'java']
          }
        ]
      };

      const result = index.transformJobsForSOLR(payload);

      expect(result.jobs[0].tags).toEqual(['java', 'c++', 'testare automata']);
    });

    it('should handle empty jobs array', () => {
      const result = index.transformJobsForSOLR({ jobs: [] });
      expect(result.jobs).toEqual([]);
    });
  });

  describe('mapToJobModel', () => {
    it('should map raw job to job model format', () => {
      const rawJob = {
        url: 'https://www.inetum.com/global/en/careers/622ac9da-9cc2-4f68-971b-8573fff27d20.html',
        title: 'Performance Testing Engineer',
        location: ['București'],
        tags: ['java', 'jmeter'],
        workmode: 'hybrid'
      };

      const result = index.mapToJobModel(rawJob, COMPANY_CIF, COMPANY_NAME);

      expect(result.url).toBe(rawJob.url);
      expect(result.title).toBe(rawJob.title);
      expect(result.company).toBe(COMPANY_NAME);
      expect(result.cif).toBe(COMPANY_CIF);
      expect(result.location).toEqual(rawJob.location);
      expect(result.tags).toEqual(rawJob.tags);
      expect(result.workmode).toBe(rawJob.workmode);
      expect(result.status).toBe('scraped');
      expect(result.date).toBeDefined();
    });

    it('should remove undefined fields', () => {
      const rawJob = {
        url: 'https://test.com/1',
        title: 'Job 1'
      };

      const result = index.mapToJobModel(rawJob, COMPANY_CIF);

      expect(result.location).toBeUndefined();
      expect(result.tags).toBeUndefined();
      expect(result.workmode).toBeUndefined();
    });

    it('should handle missing title', () => {
      const rawJob = { url: 'https://test.com/1' };

      const result = index.mapToJobModel(rawJob, COMPANY_CIF);

      expect(result.title).toBeUndefined();
      expect(result.url).toBe('https://test.com/1');
    });
  });

  describe('parseJobListing (careers page)', () => {
    it('should parse Romania jobs from the server-rendered list', () => {
      const jobs = index.parseJobListing(item());

      expect(jobs).toHaveLength(1);
      expect(jobs[0].title).toBe('Performance Testing Engineer');
      expect(jobs[0].url).toBe(
        'https://www.inetum.com/global/en/careers/622ac9da-9cc2-4f68-971b-8573fff27d20.html'
      );
      expect(jobs[0].location).toEqual(['București']);
      expect(jobs[0].contractType).toBe('Open-ended contract');
      expect(jobs[0].workmode).toBeUndefined();
    });

    it('should mark explicitly remote jobs as remote', () => {
      const jobs = index.parseJobListing(item({ remote: 'Yes', title: 'Full Stack Developer' }));

      expect(jobs[0].workmode).toBe('remote');
    });

    it('should skip jobs from other countries', () => {
      const jobs = index.parseJobListing(item({ country: 'France', location: 'France - Paris' }));

      expect(jobs).toEqual([]);
    });

    it('should skip non-job entries and invalid hrefs', () => {
      const html = `
        <div data-job-opening-id="x" data-job-opening-country="Romania">
          <h2 class="cmp-teaser__title">No link</h2>
        </div>
        <div data-job-opening-id="y" data-job-opening-country="Romania">
          <h2 class="cmp-teaser__title">Careers index</h2>
          <a class="cmp-teaser__link" href="/global/en/careers.html">Read more</a>
        </div>`;

      expect(index.parseJobListing(html)).toEqual([]);
      expect(index.parseJobListing('')).toEqual([]);
      expect(index.parseJobListing(null)).toEqual([]);
    });

    it('should deduplicate by canonical URL', () => {
      const jobs = index.parseJobListing(item() + item());

      expect(jobs).toHaveLength(1);
    });
  });

  describe('extractLocation', () => {
    it('should extract and normalize Romanian cities', () => {
      expect(index.extractLocation('Romania - Bucharest')).toEqual(['București']);
      expect(index.extractLocation('Romania - Bucharest, Cluj-Napoca')).toEqual([
        'București',
        'Cluj-Napoca'
      ]);
      expect(index.extractLocation('Bucharest')).toEqual(['București']);
    });

    it('should ignore foreign or empty locations', () => {
      expect(index.extractLocation('France - Paris')).toEqual([]);
      expect(index.extractLocation('Romania')).toEqual([]);
      expect(index.extractLocation('')).toEqual([]);
    });
  });

  describe('extractDescription', () => {
    it('should isolate the job description column from navigation', () => {
      const html = `
        <nav>Careers Azure AWS Salesforce</nav>
        <div class="columncontainer-80_20">
          <div class="column"><p>We need Java, Kubernetes and JMeter.</p></div>
          <div class="column"><p>Country Romania</p></div>
        </div>
        <footer>Data AI Cloud</footer>`;

      const description = index.extractDescription(html);
      expect(description).toContain('Java');
      expect(description).not.toContain('Careers');
      expect(description).not.toContain('Cloud');
    });
  });

  describe('isValidJobUrl / canonicalUrl', () => {
    it('should accept canonical job URLs only', () => {
      expect(
        index.isValidJobUrl(
          'https://www.inetum.com/global/en/careers/622ac9da-9cc2-4f68-971b-8573fff27d20.html'
        )
      ).toBe(true);
      expect(
        index.isValidJobUrl('https://www.inetum.com/global/en/careers.html')
      ).toBe(false);
      expect(
        index.isValidJobUrl('https://www.inetum.com/en/careers/622ac9da.html')
      ).toBe(false);
    });

    it('should strip query and hash from canonical URLs', () => {
      expect(
        index.canonicalUrl(
          'https://www.inetum.com/global/en/careers/abc.html?utm_source=x#apply'
        )
      ).toBe('https://www.inetum.com/global/en/careers/abc.html');
    });
  });

  describe('detectWorkmode / extractTags', () => {
    it('should detect workmode from the source flags and text', () => {
      expect(index.detectWorkmode('This is a hybrid role')).toBe('hybrid');
      expect(index.detectWorkmode('Fully remote position')).toBe('remote');
      expect(index.detectWorkmode('Office based')).toBe('on-site');
      expect(index.detectWorkmode('No work mode mentioned')).toBeUndefined();
      expect(index.detectWorkmode('No work mode mentioned', true)).toBe('remote');
    });

    it('should extract known technology tags', () => {
      expect(index.extractTags('Experience with Java, Linux, Docker and JMeter')).toEqual([
        'java',
        'docker',
        'linux',
        'jmeter'
      ]);
      expect(index.extractTags('No relevant skills')).toEqual([]);
    });
  });
});
