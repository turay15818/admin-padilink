/**
 * The console's map.
 *
 * One list that the rail, the finder and the breadcrumb all read, so a screen is named once and
 * cannot be called one thing in the rail and another in the header. Categories answer "what am I
 * here to do": run the day, look after the marketplace, keep it trustworthy, run emergency
 * response, reach people, handle money, keep it safe, set it up. A category with many screens is
 * split under small headings, so Emergency reads as institutions and staff, then the live
 * response, then the reference data, instead of nine links in a row.
 *
 * Nothing here draws anything; the pure helpers at the bottom are what the rail calls.
 */
import type { IconName } from '../components/Icon';

export type NavItem = {
  to: string;
  label: string;
  icon: IconName;
  /** One line on what the screen is for: the rail's tooltip, and words the finder matches. */
  hint: string;
  /** Other words somebody might type looking for it. */
  also?: string[];
  /** Routes under this one that should keep it lit: an institution's page lights Institutions. */
  under?: string[];
  /** A small heading inside the category this item sits under. */
  section?: string;
};

export type NavCategory = {
  id: string;
  title: string;
  icon: IconName;
  /** What the category is for, shown under its name when it is open and in the finder. */
  blurb: string;
  items: NavItem[];
};

export const NAV: NavCategory[] = [
  {
    id: 'today',
    title: 'Today',
    icon: 'overview',
    blurb: 'Start the day here',
    items: [
      { to: '/', label: 'Overview', icon: 'overview', hint: 'What is waiting for a decision right now', also: ['home', 'dashboard'] },
      { to: '/assistant', label: 'This morning', icon: 'spark', hint: 'A plain-words summary of what changed overnight', also: ['briefing', 'summary'] },
      { to: '/mission-control', label: 'Mission Control', icon: 'pulse', hint: 'Whether the platform itself is healthy', also: ['status', 'health', 'uptime'] },
      { to: '/services', label: 'Services', icon: 'sliders', hint: 'Which parts of the platform are up, slow or down, and restarting them', also: ['microservices', 'restart', 'stop', 'start', 'down', 'server', 'swagger', 'scalar', 'grafana'] },
    ],
  },
  {
    id: 'emergency',
    title: 'Emergency',
    icon: 'shield',
    blurb: 'Institutions and response',
    items: [
      { to: '/emergency', label: 'Institutions', icon: 'building', section: 'Institutions and staff', hint: 'Every emergency institution: police, fire, ambulance, their offices, numbers and verification', also: ['directory', 'police', 'fire', 'ambulance', 'agency', 'offices', 'stations'], under: ['/emergency/institutions'] },
      { to: '/emergency/registration', label: 'Registration', icon: 'certificate', section: 'Institutions and staff', hint: 'Registration codes for the people who run offices, and the queue of offices waiting to be approved', also: ['codes', 'register', 'approve', 'review', 'queue', 'letters', 'onboarding', 'applications'] },
      { to: '/emergency/dispatchers', label: 'Staff and dispatchers', icon: 'account', section: 'Institutions and staff', hint: 'Profile a person to an institution by region, district, chiefdom and office', also: ['dispatchers', 'people', 'profile', 'commanders', 'administrators', 'users'] },
      { to: '/emergency/places', label: 'Chiefdoms', icon: 'pin', section: 'Institutions and staff', hint: 'The chiefdoms of each district that staff and offices are placed in', also: ['places', 'districts', 'provinces', 'geography', 'chiefdom'] },
      { to: '/emergency/desk', label: 'Live desk', icon: 'flag', section: 'Response', hint: 'Incidents as they come in', also: ['desk', 'incidents', 'reports'] },
      { to: '/emergency/fleet', label: 'Fleet', icon: 'truck', section: 'Response', hint: 'Vehicles and responders', also: ['ambulances', 'vehicles', 'responders'] },
      { to: '/emergency/command', label: 'Command centre', icon: 'insights', section: 'Response', hint: 'The command centre, opened for any institution', also: ['command'] },
      { to: '/emergency/analytics', label: 'Analytics', icon: 'insights', section: 'Response', hint: 'Response times and volumes, as a report', also: ['reports', 'statistics', 'export'] },
      { to: '/emergency/verification', label: 'Numbers to ring', icon: 'flag', section: 'Reference data', hint: 'Phone numbers waiting to be rung and confirmed', also: ['verification', 'phone', 'contacts'] },
      { to: '/emergency/categories', label: 'Incident categories', icon: 'content', section: 'Reference data', hint: 'What an emergency can be reported as', also: ['types', 'categories'] },
    ],
  },
  {
    id: 'traffic',
    title: 'Traffic',
    icon: 'pin',
    blurb: 'Slow roads and journey times',
    items: [
      { to: '/traffic', label: 'Traffic', icon: 'pulse', section: 'The module', hint: 'Whether traffic is open, which parts are on, and what needs a look', also: ['congestion', 'map', 'switches', 'journey', 'module'] },
      { to: '/traffic/readiness', label: 'Go-live check', icon: 'certificate', section: 'The module', hint: 'Whether the module is fit to open to the public, worked out from the live system', also: ['launch', 'ready', 'checklist', 'open', 'deploy'] },
      { to: '/traffic/roads', label: 'Roads and speeds', icon: 'pin', section: 'The module', hint: 'The roads, and what each usually does at every hour', also: ['segments', 'usual speeds', 'places', 'sample network'] },
      { to: '/traffic/places', label: 'Places', icon: 'pin', section: 'The module', hint: 'The suburbs and landmarks people choose between, and the junctions behind them', also: ['destinations', 'junctions', 'suburbs', 'names', 'landmarks'] },
      { to: '/traffic/modes', label: 'Ways to travel', icon: 'pulse', section: 'The module', hint: 'Taxi, poda poda, keke, bike and walking: how long each takes and what it charges', also: ['fare', 'fares', 'okada', 'keke', 'taxi', 'poda poda', 'bike', 'walking', 'car', 'price'] },
      { to: '/traffic/stands', label: 'Stands and stops', icon: 'pin', section: 'The module', hint: 'Where people find a bike, keke, taxi or poda poda, and whether anyone has checked it', also: ['rank', 'taxi rank', 'okada', 'stop', 'stand', 'pickup', 'transport', 'riders'] },
      { to: '/traffic/riders', label: 'Riders', icon: 'people', section: 'Riders', hint: 'People who asked to give rides: check their papers, approve or decline with a reason, pause at once', also: ['rider', 'okada', 'keke', 'applications', 'approve', 'decline', 'suspend', 'drivers', 'queue'] },
      { to: '/traffic/riders/agents', label: 'Rider agents', icon: 'shield', section: 'Riders', hint: 'Stand leaders and field agents who sign riders up in person', also: ['stand leader', 'field agent', 'appoint', 'vouch'] },
      { to: '/traffic/riders/reports', label: 'Ride reports', icon: 'flag', section: 'Riders', hint: 'Things that went wrong on a ride, from passengers and riders', also: ['complaint', 'safety', 'fare', 'behaviour'] },
      { to: '/traffic/benchmarks', label: 'Journey checks', icon: 'insights', section: 'Trust', hint: 'Real timed journeys against what we say, and a way to match our speeds to them', also: ['benchmark', 'stopwatch', 'accuracy', 'calibrate', 'google'] },
      { to: '/traffic/reports', label: 'Road reports', icon: 'flag', section: 'Day to day', hint: 'What people reported about the road, waiting for approval', also: ['approve', 'reject', 'moderation', 'accident', 'flooding', 'queue'] },
      { to: '/traffic/closures', label: 'Closures and events', icon: 'booking', section: 'Day to day', hint: 'Road works, burst mains and events that change a journey', also: ['roadworks', 'blocked', 'procession', 'diversion'] },
      { to: '/traffic/quality', label: 'Data quality', icon: 'insights', section: 'Trust', hint: 'How much of what people see is reported, closed or only usual', also: ['accuracy', 'coverage', 'sources'] },
      { to: '/traffic/privacy', label: 'Privacy and security', icon: 'shield', section: 'Trust', hint: 'What is kept, what is never kept, and how it is protected', also: ['encryption', 'retention', 'phones', 'sharing'] },
      { to: '/traffic/audit', label: 'Audit log', icon: 'certificate', section: 'Trust', hint: 'Every change to traffic, in a chain that shows tampering', also: ['history', 'changes', 'chain', 'log'] },
    ],
  },
  {
    id: 'marketplace',
    title: 'Marketplace',
    icon: 'services',
    blurb: 'People, services and bookings',
    items: [
      { to: '/users', label: 'People', icon: 'people', hint: 'Every account, and what each is allowed to do', also: ['users', 'accounts', 'customers', 'providers'] },
      { to: '/catalog', label: 'Services', icon: 'services', hint: 'The services people offer', also: ['catalog', 'categories'] },
      { to: '/bookings', label: 'Bookings', icon: 'booking', hint: 'Bookings, and the ones that went wrong', also: ['appointments', 'orders'] },
      { to: '/content', label: 'Posted content', icon: 'content', hint: 'Posts and photos people have published', also: ['posts', 'moderation'] },
      { to: '/learn', label: 'Learn', icon: 'training', hint: 'Training and courses', also: ['courses', 'training', 'skills'] },
    ],
  },
  {
    id: 'listings',
    title: 'Listings',
    icon: 'content',
    blurb: 'For sale, to let, wanted',
    items: [
      { to: '/listing-review', label: 'Listing review', icon: 'certificate', hint: 'Listings waiting for a decision', also: ['approve', 'moderation', 'queue'] },
      { to: '/listing-categories', label: 'Categories', icon: 'content', hint: 'What can be listed, and in which groups', also: ['listing categories'] },
      { to: '/listing-ratings', label: 'Seller ratings', icon: 'certificate', hint: 'Ratings sellers have reported as unfair', also: ['reviews', 'stars'] },
      { to: '/listing-rules', label: 'Word list', icon: 'content', hint: 'Words that hold a listing back for review', also: ['banned', 'filter', 'rules'] },
      { to: '/launcher', label: 'Floating button', icon: 'content', hint: 'The button that opens the listings launcher in the app', also: ['launcher', 'fab'] },
    ],
  },
  {
    id: 'trust',
    title: 'Verification',
    icon: 'certificate',
    blurb: 'Who and what has been checked',
    items: [
      { to: '/identity', label: 'Identity', icon: 'certificate', hint: 'ID checks', also: ['kyc', 'id'] },
      { to: '/documents', label: 'Documents', icon: 'certificate', hint: 'Certificates and licences people uploaded', also: ['licence', 'license', 'certificates'] },
      { to: '/vouches', label: 'Vouches', icon: 'certificate', hint: 'People vouching for each other', also: ['references', 'trust'] },
      { to: '/medical', label: 'Medical verification', icon: 'certificate', hint: 'Medical practitioners and their licences', also: ['doctors', 'nurses', 'health'] },
      { to: '/facilities', label: 'Health facilities', icon: 'certificate', hint: 'Hospitals and clinics', also: ['hospitals', 'clinics'] },
      { to: '/field', label: 'Field work', icon: 'certificate', hint: 'Codes issued at the gate, and the town-and-section tree', also: ['codes', 'towns', 'sections'] },
    ],
  },
  {
    id: 'grow',
    title: 'Grow and reach',
    icon: 'insights',
    blurb: 'Growth, adverts and notifications',
    items: [
      { to: '/growth', label: 'Growth', icon: 'insights', section: 'Growth', hint: 'Sign-ups and who is staying', also: ['signups', 'retention'] },
      { to: '/demand', label: 'What people wanted', icon: 'search', section: 'Growth', hint: 'Searches that found nothing', also: ['searches', 'demand'] },
      { to: '/ambassadors', label: 'Ambassadors', icon: 'people', section: 'Growth', hint: 'People who bring others in', also: ['referrals'] },
      { to: '/adverts', label: 'Adverts', icon: 'advert', section: 'Placements', hint: 'Paid and house adverts', also: ['ads', 'banners'] },
      { to: '/spotlight', label: 'Spotlight', icon: 'spark', section: 'Placements', hint: 'Who is featured', also: ['featured'] },
      { to: '/notifications', label: 'Notification engine', icon: 'pulse', section: 'Notifications', hint: 'How notifications are doing', also: ['push', 'engine'] },
      { to: '/broadcasts', label: 'Compose and send', icon: 'advert', section: 'Notifications', hint: 'Write a message and send it to an audience', also: ['broadcast', 'send'] },
      { to: '/audiences', label: 'Audiences', icon: 'people', section: 'Notifications', hint: 'Who a message goes to', also: ['segments'] },
      { to: '/promos', label: 'Paid promos', icon: 'agreement', section: 'Notifications', hint: 'Notifications businesses paid for', also: ['promotions'] },
    ],
  },
  {
    id: 'inbox',
    title: 'Inbox',
    icon: 'mail',
    blurb: 'Conversations with people',
    items: [
      { to: '/support', label: 'Support chat', icon: 'people', hint: 'People asking for help', also: ['help', 'tickets'] },
      { to: '/messages', label: 'Messages', icon: 'mail', hint: 'Messages sent to the platform', also: ['contact'] },
    ],
  },
  {
    id: 'money',
    title: 'Money',
    icon: 'agreement',
    blurb: 'Payments and what is owed',
    items: [
      { to: '/payments', label: 'Payments', icon: 'agreement', hint: 'Payments taken and refunded', also: ['refunds', 'transactions'] },
      { to: '/ledger', label: 'Money owed', icon: 'agreement', hint: 'What is owed, and to whom', also: ['ledger', 'payouts'] },
      { to: '/reports', label: 'Reports', icon: 'agreement', hint: 'Money reports to download', also: ['export', 'finance'] },
    ],
  },
  {
    id: 'safety',
    title: 'Safety and audit',
    icon: 'audit',
    blurb: 'Complaints, threats and the record',
    items: [
      { to: '/complaints', label: 'Complaints', icon: 'flag', hint: 'What people complained about', also: ['reports', 'abuse'] },
      { to: '/threats', label: 'Threat centre', icon: 'shield', hint: 'What was done to the platform', also: ['attacks', 'security'] },
      { to: '/signals', label: 'Signals', icon: 'eye', hint: 'What the nightly sweep noticed: shared IDs, clustered reviews, odd prices', also: ['fraud', 'duplicates'] },
      { to: '/audit', label: 'Audit trail', icon: 'audit', hint: 'Who changed what, and why', also: ['history', 'changes'] },
      { to: '/logs', label: 'Logs', icon: 'logs', hint: 'What the software did', also: ['errors'] },
    ],
  },
  {
    id: 'setup',
    title: 'Setup',
    icon: 'sliders',
    blurb: 'Team, modules and settings',
    items: [
      { to: '/team', label: 'Admin team', icon: 'shield', section: 'Team', hint: 'Who can use this console, and what they may do', also: ['admins', 'roles', 'permissions'] },
      { to: '/account', label: 'Account and password', icon: 'account', section: 'Team', hint: 'Your own sign-in and password', also: ['profile', 'password'] },
      { to: '/modules', label: 'Modules', icon: 'shield', section: 'Platform', hint: 'Switch Health and Emergency on or off', also: ['features', 'switch', 'enable'] },
      { to: '/navigation', label: 'Bottom bar', icon: 'overview', section: 'Platform', hint: 'The tabs at the bottom of the app', also: ['tabs', 'menu'] },
      { to: '/security/keys', label: 'Sealing key', icon: 'lock', section: 'Platform', hint: 'The key every app seals its requests with, and when it changes', also: ['encryption', 'rotation', 'rotate', 'keys', 'security'] },
      { to: '/settings', label: 'Settings', icon: 'lock', section: 'Platform', hint: 'Platform settings, maintenance mode', also: ['maintenance', 'governance'] },
      { to: '/languages', label: 'Languages', icon: 'speech', section: 'Platform', hint: 'Translations', also: ['translations', 'krio'] },
      { to: '/channels', label: 'WhatsApp number', icon: 'speech', section: 'Platform', hint: 'Whether the WhatsApp number is still answering', also: ['whatsapp', 'webhook'] },
    ],
  },
];

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

/** Is this item the screen the person is on? The longest matching route wins, so /emergency does not light for /emergency/fleet. */
export function activeItem(pathname: string): { category: NavCategory; item: NavItem } | null {
  const here = clean(pathname);
  let best: { category: NavCategory; item: NavItem; length: number } | null = null;
  for (const category of NAV) {
    for (const item of category.items) {
      for (const root of [item.to, ...(item.under ?? [])]) {
        const at = clean(root);
        const hit = at === '/' ? here === '/' : here === at || here.startsWith(`${at}/`);
        if (hit && (!best || at.length > best.length)) best = { category, item, length: at.length };
      }
    }
  }
  return best ? { category: best.category, item: best.item } : null;
}

export type FinderHit = { category: NavCategory; item: NavItem };

/** Screens whose name, hint, alternative words or category match every word typed; names rank above the rest. */
export function find(query: string): FinderHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: (FinderHit & { score: number })[] = [];
  for (const category of NAV) {
    for (const item of category.items) {
      const name = item.label.toLowerCase();
      const rest = `${item.hint} ${(item.also ?? []).join(' ')} ${category.title} ${item.section ?? ''}`.toLowerCase();
      if (!words.every(w => name.includes(w) || rest.includes(w))) continue;
      const score = words.reduce((n, w) => n + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 0), 0);
      hits.push({ category, item, score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).map(({ category, item }) => ({ category, item }));
}
