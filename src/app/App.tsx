/**
 * Session gate. Nothing renders until the API confirms this token belongs to an
 * administrator — the console never decides that for itself from a stored flag.
 */
import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Shell } from './Shell';
import { SignIn } from '../pages/SignIn';
import { Overview } from '../pages/Overview';
import { People, Person } from '../pages/People';
import { Growth } from '../pages/Growth';
import { Assistant } from '../pages/Assistant';
import { Demand } from '../pages/Demand';
import { Catalog } from '../pages/Catalog';
import { Audit } from '../pages/Audit';
import { Documents } from '../pages/Documents';
import { Identity } from '../pages/Identity';
import { Vouches } from '../pages/Vouches';
import { Medical } from '../pages/Medical';
import { Facilities } from '../pages/Facilities';
import { Field } from '../pages/Field';
import { Adverts } from '../pages/Adverts';
import { Account } from '../pages/Account';
import { Team } from '../pages/Team';
import { Bookings, Booking } from '../pages/Bookings';
import { Complaints } from '../pages/Complaints';
import { Support } from '../pages/Support';
import { Spotlight } from '../pages/Spotlight';
import { Languages } from '../pages/Languages';
import { Logs } from '../pages/Logs';
import { MissionControl } from '../pages/MissionControl';
import { Threats } from '../pages/Threats';
import { Signals } from '../pages/Signals';
import { Channels } from '../pages/Channels';
import { Payments } from '../pages/Payments';
import { Ambassadors } from '../pages/Ambassadors';
import { Messages } from '../pages/Messages';
import { Content } from '../pages/Content';
import { ListingCategories } from '../pages/ListingCategories';
import { ListingReview } from '../pages/ListingReview';
import { ListingRules } from '../pages/ListingRules';
import { ListingRatings } from '../pages/ListingRatings';
import { Launcher } from '../pages/Launcher';
import { Learn } from '../pages/Learn';
import { Broadcasts } from '../pages/Broadcasts';
import { NotificationEnginePage } from '../pages/NotificationEngine';
import { Audiences } from '../pages/Audiences';
import { EditAudience } from '../pages/EditAudience';
import { ComposeBroadcast } from '../pages/ComposeBroadcast';
import { Promos } from '../pages/Promos';
import { Governance } from '../pages/Governance';
import { Modules } from '../pages/Modules';
import { EmergencyDirectory } from '../pages/EmergencyDirectory';
import { EmergencyInstitution } from '../pages/EmergencyInstitution';
import { EmergencyAnalytics } from '../pages/EmergencyAnalytics';
import { EmergencyVerification } from '../pages/EmergencyVerification';
import { EmergencyDesk } from '../pages/EmergencyDesk';
import { EmergencyDispatchers } from '../pages/EmergencyDispatchers';
import { EmergencyPlaces } from '../pages/EmergencyPlaces';
import { EmergencyRegistration } from '../pages/EmergencyRegistration';
import { EmergencyFleet } from '../pages/EmergencyFleet';
import { EmergencyCommand } from '../pages/EmergencyCommand';
import { EmergencyCategories } from '../pages/EmergencyCategories';
import { TrafficOverview } from '../pages/TrafficOverview';
import { TrafficRoads } from '../pages/TrafficRoads';
import { TrafficReports } from '../pages/TrafficReports';
import { TrafficClosures } from '../pages/TrafficClosures';
import { TrafficQuality } from '../pages/TrafficQuality';
import { TrafficPlaces } from '../pages/TrafficPlaces';
import { TrafficModes } from '../pages/TrafficModes';
import { TrafficStands } from '../pages/TrafficStands';
import { TrafficRiders } from '../pages/TrafficRiders';
import { TrafficRiderReview } from '../pages/TrafficRiderReview';
import { TrafficRiderAgents } from '../pages/TrafficRiderAgents';
import { TrafficRideReports } from '../pages/TrafficRideReports';
import { TrafficBenchmarks } from '../pages/TrafficBenchmarks';
import { TrafficReadiness } from '../pages/TrafficReadiness';
import { TrafficPrivacy } from '../pages/TrafficPrivacy';
import { SealingKeys } from '../pages/SealingKeys';
import { Services } from '../pages/Services';
import { TrafficAudit } from '../pages/TrafficAudit';
import { Navigation } from '../pages/Navigation';
import { Ledger } from '../pages/Ledger';
import { Reports } from '../pages/Reports';
import { AcceptInvite } from '../pages/AcceptInvite';
import { NotFound } from '../pages/ErrorPage';
import { Loading } from '../components/ui';
import { adminApi, type AdminIdentity } from '../api/admin';
import { loadSession, onSessionChange } from '../api/client';

export function App() {
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [checking, setChecking] = useState(true);

  // Re-check on boot, and whenever a 401 clears the session from under us.
  useEffect(() => {
    const verify = () => {
      if (!loadSession()) {
        setIdentity(null);
        setChecking(false);
        return;
      }
      adminApi.me()
        .then(setIdentity)
        .catch(() => setIdentity(null))
        .finally(() => setChecking(false));
    };
    verify();
    return onSessionChange(session => { if (!session) setIdentity(null); });
  }, []);

  // Read before the gate, on purpose. Someone opening an invitation link has no session —
  // that is the whole point of the link — so this one path renders without one.
  const invited = window.location.pathname.match(/^\/invite\/(.+)$/);
  if (invited) return <AcceptInvite token={decodeURIComponent(invited[1])} />;

  if (checking) return <Loading label="Checking your access…" />;
  if (!identity) return <SignIn onSignedIn={setIdentity} />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell identity={identity} />}>
          <Route path="/" element={<Overview />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/growth" element={<Growth />} />
          <Route path="/demand" element={<Demand />} />
          <Route path="/users" element={<People />} />
          <Route path="/users/:userId" element={<Person identity={identity} />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/identity" element={<Identity />} />
          <Route path="/vouches" element={<Vouches />} />
          <Route path="/medical" element={<Medical />} />
          <Route path="/facilities" element={<Facilities />} />
          <Route path="/field" element={<Field />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/bookings/:bookingId" element={<Booking identity={identity} />} />
          <Route path="/complaints" element={<Complaints identity={identity} />} />
          <Route path="/support" element={<Support />} />
          <Route path="/spotlight" element={<Spotlight />} />
          <Route path="/languages" element={<Languages />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/mission-control" element={<MissionControl />} />
          <Route path="/services" element={<Services />} />
          <Route path="/threats" element={<Threats />} />
          <Route path="/signals" element={<Signals />} />
          <Route path="/channels" element={<Channels />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/ambassadors" element={<Ambassadors />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/content" element={<Content identity={identity} />} />
          <Route path="/listing-categories" element={<ListingCategories identity={identity} />} />
          <Route path="/listing-review" element={<ListingReview identity={identity} />} />
          <Route path="/launcher" element={<Launcher identity={identity} />} />
          <Route path="/listing-ratings" element={<ListingRatings identity={identity} />} />
          <Route path="/listing-rules" element={<ListingRules identity={identity} />} />
          <Route path="/learn" element={<Learn identity={identity} />} />
          <Route path="/notifications" element={<NotificationEnginePage />} />
          <Route path="/broadcasts" element={<Broadcasts identity={identity} />} />
          <Route path="/audiences" element={<Audiences />} />
          <Route path="/audiences/new" element={<EditAudience />} />
          <Route path="/audiences/:audienceId" element={<EditAudience />} />
          <Route path="/broadcasts/new" element={<ComposeBroadcast />} />
          <Route path="/adverts" element={<Adverts />} />
          <Route path="/promos" element={<Promos />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/team" element={<Team identity={identity} />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/ledger" element={<Ledger />} />
          <Route path="/modules" element={<Modules identity={identity} />} />
          <Route path="/emergency" element={<EmergencyDirectory identity={identity} />} />
          <Route path="/emergency/institutions/:id" element={<EmergencyInstitution identity={identity} />} />
          <Route path="/emergency/verification" element={<EmergencyVerification identity={identity} />} />
          <Route path="/emergency/desk" element={<EmergencyDesk identity={identity} />} />
          <Route path="/emergency/dispatchers" element={<EmergencyDispatchers identity={identity} />} />
          <Route path="/emergency/registration" element={<EmergencyRegistration identity={identity} />} />
          <Route path="/emergency/places" element={<EmergencyPlaces identity={identity} />} />
          <Route path="/emergency/fleet" element={<EmergencyFleet identity={identity} />} />
          <Route path="/emergency/command" element={<EmergencyCommand identity={identity} />} />
          <Route path="/emergency/analytics" element={<EmergencyAnalytics identity={identity} />} />
          <Route path="/emergency/categories" element={<EmergencyCategories identity={identity} />} />
          <Route path="/traffic" element={<TrafficOverview identity={identity} />} />
          <Route path="/traffic/roads" element={<TrafficRoads identity={identity} />} />
          <Route path="/traffic/import" element={<TrafficRoads identity={identity} startImporting />} />
          <Route path="/traffic/places" element={<TrafficPlaces identity={identity} />} />
          <Route path="/traffic/modes" element={<TrafficModes identity={identity} />} />
          <Route path="/traffic/stands" element={<TrafficStands identity={identity} />} />
          <Route path="/traffic/riders" element={<TrafficRiders identity={identity} />} />
          <Route path="/traffic/riders/agents" element={<TrafficRiderAgents identity={identity} />} />
          <Route path="/traffic/riders/reports" element={<TrafficRideReports identity={identity} />} />
          <Route path="/traffic/riders/:id" element={<TrafficRiderReview identity={identity} />} />
          <Route path="/traffic/benchmarks" element={<TrafficBenchmarks identity={identity} />} />
          <Route path="/traffic/readiness" element={<TrafficReadiness identity={identity} />} />
          <Route path="/traffic/reports" element={<TrafficReports identity={identity} />} />
          <Route path="/traffic/closures" element={<TrafficClosures identity={identity} />} />
          <Route path="/traffic/quality" element={<TrafficQuality identity={identity} />} />
          <Route path="/traffic/privacy" element={<TrafficPrivacy identity={identity} />} />
          <Route path="/traffic/audit" element={<TrafficAudit identity={identity} />} />
          <Route path="/security/keys" element={<SealingKeys identity={identity} />} />
          <Route path="/navigation" element={<Navigation identity={identity} />} />
          <Route path="/settings" element={<Governance identity={identity} />} />
          <Route path="/account" element={<Account identity={identity} />} />
          {/* A page, not a redirect. Sending an unknown URL to the overview means somebody
              following a stale or truncated link lands on a working screen and concludes the
              link was fine and the data has gone — the redirect hides the very mistake it is
              meant to report. */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
