// Every fact here comes from the project's own repository (README, docs,
// package manifests). Keep it that way: no invented clients, numbers or quotes.

export type FlowNode = {
  label: string;
  note?: string;
  /** hardware is drawn dashed; person is drawn as a pill */
  kind?: 'software' | 'hardware' | 'person';
};

/** One step of a system diagram. An array is a stack of parallel nodes. */
export type FlowStep = FlowNode | FlowNode[];

export type Fact = { value: string; label: string };

export type Section = {
  heading: string;
  body: string[];
  points?: string[];
};

export type Project = {
  slug: string;
  order: number;
  title: string;
  kicker: string;
  summary: string;
  /** one line for cards and meta descriptions */
  oneLiner: string;
  role: string;
  year: string;
  stack: string[];
  facts: Fact[];
  flow: FlowStep[];
  flowCaption: string;
  sections: Section[];
  repo?: string;
  /** shown instead of a repository link, for example when the code is private */
  repoNote?: string;
  /** the running product, shown as "Live platform" (not source code) */
  live?: string;
  /**
   * Where the numbers on the page come from. Each source is a text file in
   * content/sources/; the site-ops agent checks every fact against it.
   */
  sources?: string[];
  accent: 'blue' | 'mint' | 'amber' | 'violet';
};

export const projects: Project[] = [
  {
    // Every figure here is in content/sources/evamed.md, with where it comes
    // from in the EVAMED repository.
    slug: 'evamed',
    order: 1,
    title: 'EVAMED',
    kicker: 'Full-stack product',
    oneLiner:
      'A life-cycle assessment platform that tells architects the environmental cost of a building before it is built.',
    summary:
      'EVAMED lets architects and engineers model a building stage by stage, from materials to demolition, and see its environmental impact. I joined after the original team left and continued development of the platform: I merged it into one repository, modernised it, and every change now ships through an automated pipeline.',
    role: 'Full-Stack Web Development Intern, Universidad Iberoamericana',
    year: '2026',
    stack: [
      'Angular 22',
      'TypeScript',
      'Django 5.2',
      'Django REST Framework',
      'PostgreSQL 17',
      'Firebase Auth',
      'Claude Haiku 5.5',
      'Docker',
      'Terraform',
      'AWS Lightsail',
      'GitHub Actions',
    ],
    facts: [
      {
        value: '87.6%',
        label: 'of AI translations pass all seven checks (134/153, measured)',
      },
      {
        value: '370+',
        label: 'commits since the platform moved into one repository (June 2026)',
      },
      { value: '0', label: 'AWS keys stored in the pipeline; deploys use short-lived logins' },
    ],
    flow: [
      { label: 'Architect', note: 'in the browser', kind: 'person' },
      { label: 'Angular app', note: 'project editor, charts' },
      { label: 'Django API', note: 'REST, token-verified' },
      [
        { label: 'PostgreSQL', note: 'projects, catalogues' },
        { label: 'Impact data', note: 'ecoinvent, EPiC, EPDs' },
      ],
    ],
    flowCaption:
      'A project edit travels from the browser through the API to the database, and impact factors come from external life-cycle databases.',
    sections: [
      {
        heading: 'The problem',
        body: [
          'The platform already existed, split across separate repositories, with a home page that fired more than fifteen requests at once and recalculated every project in the browser on every load. It was slow, hard to deploy and risky to change.',
        ],
      },
      {
        heading: 'What I did',
        body: [
          'I merged the front end, API and deployment into a single repository, upgraded the stack to current versions and put tests and an automated deploy in front of every change.',
        ],
        points: [
          'Found and fixed the performance problems: duplicate requests, missing database indexes, one query per row, and results computed eagerly for projects nobody had opened.',
          'Built a material explorer backed by external life-cycle databases, with on-demand translation of material descriptions into Spanish.',
          'Rebuilt the editing flow so each life-cycle stage is edited in place, on desktop and on a phone.',
          'Wrote the design system down so new screens match the existing product instead of drifting from it.',
        ],
      },
      {
        heading: 'Measuring the AI feature',
        body: [
          'Material descriptions from ecoinvent and other databases arrive in English, so the explorer translates them into Mexican Spanish with Claude Haiku 5.5 on request. I built an evaluation for it: 51 real catalogue descriptions, each translated 3 times and scored by seven deterministic checks covering numbers, URLs, standards, brands, language, clean output and length.',
          'The prompt in production passes every check on 87.6% of translations (134/153). A one-line change reaches 96.7% (148/153), but I haven’t shipped it, because it broke one item. 300 translations cost about USD 0.06.',
        ],
      },
      {
        heading: 'How it ships',
        body: [
          'The whole environment is described in Terraform. Merging to the main branch runs the back-end, front-end and audit jobs, and only then deploys to the live dev environment. The pipeline logs in to AWS with a short-lived identity, so no long-lived keys sit in the repository settings.',
          'Before the December redesign reached the main branch, I ran an end-to-end QA pass on an isolated copy of the stack that found and fixed 12 bugs, including an Excel import that silently dropped data and deletes with no confirmation. 674 front-end tests passed, and the API logged 0 server errors for the whole run.',
        ],
      },
    ],
    sources: ['evamed.md'],
    // The repository is private, so link to the running platform instead.
    live: 'https://dev.evamediber.click/auth/login',
    accent: 'mint',
  },
  {
    // Every figure here is in content/sources/pronatura.md. No radar data
    // (positions, tracks, offline windows) may appear here; a test enforces it.
    slug: 'pronatura-report-service',
    order: 2,
    title: 'Pronatura report service',
    kicker: 'Reporting service',
    oneLiner:
      'A service that builds Pronatura Noroeste’s monthly radar activity reports for six marine conservation sites and emails them, with a failure-triage agent that never sees the radar data.',
    summary:
      'Pronatura Noroeste compiled a monthly activity report for each of its six marine radar sites by hand. I built a Python service, now running in production, that downloads each site’s data from the ProtectedSeas M2 API, renders a branded PDF and emails it on a schedule. I then added checks that recount every report before it is sent, and an agent that diagnoses failed runs.',
    role: 'Volunteer Software Developer, Pronatura Noroeste',
    year: 'June–August 2026',
    stack: [
      'Python 3.12',
      'Flask 3.1',
      'HTMX',
      'APScheduler',
      'WeasyPrint',
      'SQLite',
      'Claude Haiku 5.5',
      'Docker',
      'Caddy',
      'Terraform',
      'AWS Lightsail',
      'GitHub Actions',
    ],
    facts: [
      {
        value: '27/27',
        label: 'rule-decided failure cases classified correctly (33-case labelled set)',
      },
      { value: '13 ms', label: 'from a failed run to its alert, in-process (was days)' },
      { value: '186', label: 'tests passing, up from 116' },
    ],
    flow: [
      { label: 'ProtectedSeas M2 API', note: 'monthly radar data per site' },
      { label: 'Report service', note: 'recount, PDF, email; triage on failure' },
      { label: 'Recipients', note: 'each site’s mailing list', kind: 'person' },
    ],
    flowCaption:
      'Each month the service downloads every site’s data, checks the totals against an independent recount, renders the PDF and emails it. A failed step goes to the triage agent with the radar data stripped out.',
    sections: [
      {
        heading: 'The problem',
        body: [
          'Each month, someone at Pronatura Noroeste compiled an activity report for each of six marine radar sites by hand: more than 10 hours of work a month, by staff estimate. When a run failed, nobody found out until days after the report was due, and nothing checked that a report’s numbers were right before it reached partners.',
        ],
      },
      {
        heading: 'What I built',
        body: [
          'A Python service that runs on a monthly schedule: it downloads each site’s data from the ProtectedSeas M2 API, aggregates the month, renders a branded PDF with WeasyPrint and emails it to that site’s recipients. It is deployed on AWS and already sends the monthly reports.',
        ],
        points: [
          'An admin panel in Spanish, built with Flask and HTMX, where staff manage sites, recipients and schedules, rerun a month and download past reports.',
          'Reconciliation: before any email goes out, the report’s totals are compared with an independent recount on a separate code path, plus data-quality checks. Any mismatch blocks the send until an admin approves an audited override.',
          'Failure triage: rules classify the known failures (403, 429, server errors, timeouts, email, rendering, configuration). Only when they can’t decide is Claude Haiku 5.5 asked, and it can only answer with one of nine categories. It proposes one action from a fixed list of five, nothing runs without a staff click, and every proposal, decision and outcome goes into an append-only audit log.',
          'Privacy: a tested redaction layer that only lets listed fields through keeps radar data and free-form error text away from the model.',
          'Production on AWS Lightsail, built with Terraform: Route 53 health check, SNS alerts, nightly S3 backups and daily snapshots. Deploys run from GitHub Actions through OIDC, with an automatic rollback if the health check fails, and an hourly watchdog catches runs that never start.',
        ],
      },
      {
        heading: 'Results',
        body: [
          'On a set of 33 labelled failure cases (3 from real incidents, 30 synthetic variants), the rules classified all 27 they handle correctly. The 6 cases left to the model haven’t been measured yet.',
          'No proposal can fall outside the action list; a test checks this.',
          'A failed run triggers its alert 13 ms later, measured inside the service, and the email then takes a few seconds. Before, failures were noticed days later, according to the operator. A run that never starts is caught within about 7 hours.',
          'The test suite grew from 116 to 186 tests.',
        ],
      },
    ],
    repoNote: 'Private repository',
    sources: ['pronatura.md'],
    accent: 'mint',
  },
  {
    slug: 'drone-ground-control',
    order: 3,
    title: 'Drone ground control',
    kicker: 'Real-time web app',
    oneLiner:
      'A web page that flies a real drone: browser to Raspberry Pi to radio, with a failsafe on every link.',
    summary:
      'A pilot opens a web page on a phone or computer and flies an ExpressLRS drone, with no handheld transmitter. A Raspberry Pi turns the page’s commands into radio frames in real time and serves the live video to several viewers.',
    role: 'Lead developer on a university capstone team',
    year: '2026',
    stack: ['JavaScript', 'Node.js', 'WebSocket', 'C', 'WebRTC', 'Raspberry Pi', 'systemd'],
    facts: [
      {
        value: '300 ms',
        label: 'of silence from the pilot, gateway or browser triggers the failsafe',
      },
      { value: '< 1 s', label: 'target to detect and respond to a failure on any link' },
      {
        value: '3',
        label: 'layers under test: C core, gateway, and a headless browser end to end',
      },
    ],
    flow: [
      { label: 'Pilot', note: 'phone or computer', kind: 'person' },
      { label: 'Web app', note: 'touch and keyboard' },
      { label: 'Gateway', note: 'Node.js, WebSocket' },
      { label: 'Real-time core', note: 'C, isolated CPU' },
      { label: 'ELRS radio', note: 'USB transmitter', kind: 'hardware' },
      { label: 'Drone', note: 'in line of sight', kind: 'hardware' },
    ],
    flowCaption:
      'Stick movements leave the browser over a WebSocket, cross the gateway to a real-time C program, and go out over the radio as control frames.',
    sections: [
      {
        heading: 'The problem',
        body: [
          'Flying a drone normally needs a dedicated handheld transmitter. The goal was to replace it with a web page anyone can open, without ever letting a slow network or a busy video stream put the aircraft at risk.',
        ],
      },
      {
        heading: 'What we built',
        body: [
          'Three pieces that each do one job: a pilot page with no build step, a gateway that speaks HTTPS and WebSocket, and a small C program that owns the radio and runs on its own CPU core so video can never starve control.',
        ],
        points: [
          'Arming needs zero throttle and a deliberate press-and-hold.',
          'Losing the pilot, the gateway or the browser’s focus triggers a failsafe that only an explicit acknowledgement clears.',
          'Live video is served to two or more local viewers over WebRTC.',
          'An experimental relay extends control over the internet.',
        ],
      },
      {
        heading: 'Tested without a drone',
        body: [
          'The C code is tested against a fake radio module on a pseudo-terminal, and an end-to-end test drives a headless browser through the gateway into the core. Most bugs are caught at a desk with the propellers off.',
        ],
      },
    ],
    repo: 'https://github.com/AustenLynn/elrs-web-gcs',
    accent: 'amber',
  },
  {
    slug: 'visualnmap',
    order: 4,
    title: 'VisualNmap',
    kicker: 'Tool made usable',
    oneLiner:
      'A local web dashboard that turns Nmap, a powerful command-line network scanner, into something a beginner can use safely.',
    summary:
      'Nmap is the standard tool for finding out what is on a network, and it is controlled by dozens of cryptic flags. VisualNmap replaces the flags with a guided wizard, explains every choice in plain language and shows results people can read.',
    role: 'Solo: design, front end, back end, packaging',
    year: '2026',
    stack: ['React 18', 'TypeScript', 'Vite', 'FastAPI', 'Python', 'SQLite', 'Docker'],
    facts: [
      { value: '4', label: 'steps in the guided wizard, from question to running scan' },
      { value: '2', label: 'modes: guided for learners, a one-screen builder for experts' },
      { value: '0', label: 'free-text arguments accepted; every option is on an allowlist' },
    ],
    flow: [
      { label: 'You', note: 'click, never type flags', kind: 'person' },
      { label: 'React dashboard', note: 'wizard, live command' },
      { label: 'FastAPI server', note: 'localhost only' },
      { label: 'Nmap', note: 'started without a shell' },
      { label: 'Readable results', note: 'history, compare, export' },
    ],
    flowCaption:
      'Choices in the wizard become a validated list of arguments. Nmap runs directly, never through a shell, and its output comes back as plain-language results.',
    sections: [
      {
        heading: 'The problem',
        body: [
          'People learning networking are told to "just use Nmap" and then face a wall of flags with no idea which are slow, which are noisy and which need administrator rights. Mistakes are easy and, on the wrong network, can be illegal.',
        ],
      },
      {
        heading: 'What I built',
        body: [
          'A dashboard that runs on your own machine. A four-step wizard asks what you want to find out, what to scan and how fast, then shows the exact command it built with every part explained on hover.',
        ],
        points: [
          'Live progress while a scan runs, with a cancel button.',
          'Results as hosts, open ports and services, with a "what is this?" note for common ports.',
          'History: reopen past scans, run them again, compare two scans, export to XML or JSON.',
          'One script to install and start it, or a Docker setup that keeps everything in a container.',
        ],
      },
      {
        heading: 'Built to be safe',
        body: [
          'The app runs a powerful tool with elevated rights, so it is locked down on purpose. It only listens on your own computer, only allowlisted options can reach Nmap, targets are validated, and requests from other websites or other host names are rejected.',
        ],
      },
    ],
    repo: 'https://github.com/AustenLynn/VisualNmap',
    accent: 'blue',
  },
  {
    slug: 'beyond-the-browser',
    order: 5,
    title: 'Beyond the browser',
    kicker: 'Range',
    oneLiner:
      'Sensors, firmware and machine learning: the work that lets a web app do more than show forms.',
    summary:
      'Some projects need more than screens. These three show the parts I can bring when yours does: a wearable sensor feeding a phone app, a model that predicts when a robot is about to cause harm, and a forecasting problem solved by first working out what was really being asked.',
    role: 'Solo',
    year: '2026',
    stack: ['Python', 'scikit-learn', 'Flutter', 'Dart', 'ESP32', 'Bluetooth LE'],
    facts: [
      { value: '0.8224', label: 'public leaderboard score on a robot-safety prediction challenge' },
      { value: '~70 Hz', label: 'motion data streamed from a wearable sensor over Bluetooth' },
      { value: '88.8%', label: 'of a forecasting test set found to be interpolation in disguise' },
    ],
    flow: [
      { label: 'Sensor', note: 'ESP32 and motion unit', kind: 'hardware' },
      { label: 'Phone app', note: 'Flutter, live chart' },
      { label: 'ML service', note: 'Python, classification' },
      { label: 'Verdict', note: 'shown on the phone' },
    ],
    flowCaption:
      'The golf swing analyser: a sensor on the club streams a swing to a phone, which sends it to a model and shows the verdict.',
    sections: [
      {
        heading: 'Golf swing analyser',
        body: [
          'A small sensor worn during a swing streams motion data over Bluetooth to an Android app. The app detects the swing, sends it to a Python service for classification and shows the result, with a history of past swings. I built the firmware, the app and the model.',
        ],
      },
      {
        heading: 'Predicting robot safety events',
        body: [
          'For a physical-AI safety challenge, the task was to predict, from under a second of camera frames and robot telemetry, the chance of a safety event if the robot continues, slows or stops. Four submissions took the score from 0.7866 to 0.8224, mostly by engineering better features and generating more training episodes.',
        ],
      },
      {
        heading: 'Forecasting global water storage',
        body: [
          'A challenge framed as forecasting water storage one month ahead across the globe. Before modelling, I checked the test set and found most of the months to predict sat between two observed ones. Treating it as interpolation, with a simple baseline to beat, was the honest way to approach it.',
        ],
      },
    ],
    repo: 'https://github.com/AustenLynn',
    accent: 'violet',
  },
];

/** The project's source repository, if `repo` points at one (not a profile). */
export const repositoryOf = (p: Project) =>
  p.repo && /^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/.test(p.repo) ? p.repo : undefined;

export const bySlug = (slug: string) => projects.find((p) => p.slug === slug);
