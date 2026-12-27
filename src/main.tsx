import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, Marker } from 'maplibre-gl';
import { createClient } from '@supabase/supabase-js';
import { AdminPartnersPanel, MyCouponsPanel, MyQuestsPanel, MyShopPanel, PartnerPerkFields, PartnerRequestPanel, QuestPerkList, QuestPosterPanel, friendlyPerkError, type PartnerBusiness, type QuestPerk } from './perks';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';

type QuestStatus = 'open' | 'live' | 'ended' | 'pending' | 'cancelled';
type Quest = {
  id: string; title: string; type: string; reward: string; place: string;
  lat: number; lng: number; start: string; min: number; max: number;
  players: string[]; status: QuestStatus; rules: string; winnerRule?: string; winnerName?: string; winnerReason?: string; endsAt?: number; hasWinner?: boolean; host: string; hostId?: string; rewardKind?: 'none' | 'badge' | 'voucher' | 'money'; creative?: boolean; sponsored?: boolean; perks?: QuestPerk[]; isDemo?: boolean; startsAt: number; demoCode?: string; rewardStatus?: string; isWinner?: boolean;
};
type QuestDraft = { title: string; type: string; reward: string; rewardKind: 'none' | 'badge' | 'voucher'; huntCode: string; start: string; end: string; place: string; min: string; max: string; rules: string; winnerRule: string };
type PartnerPerkDraft = { businessId: string; checkinTitle: string; checkinTerms: string; checkinClaims: string; checkinDays: string; winnerTitle: string; winnerTerms: string; winnerClaims: string; winnerDays: string };
type Panel = '' | 'quest' | 'login' | 'create' | 'tutorial' | 'play' | 'code' | 'upload' | 'profile' | 'admin' | 'result' | 'report' | 'judge' | 'leaderboard' | 'alerts' | 'partner' | 'shop' | 'coupons' | 'myquests' | 'poster';

const seedQuests: Quest[] = [
  { id: 'q1', title: 'The Hidden Garden Cache', type: 'Treasure hunt', reward: '₹400', place: 'Cubbon Park, Bengaluru', lat: 12.975, lng: 77.592, start: 'Today, 4:30 PM', startsAt: Date.now() + 90 * 60_000, min: 3, max: 8, players: ['Mira', 'Dev'], status: 'open', rules: 'Find the brass fox marker near a public garden path. Check in at the spot and enter the clue code. Stay on public paths.', host: 'Aarav', demoCode: 'FOX400', isDemo: true },
  { id: 'q2', title: 'Monsoon Color Hunt', type: 'Photo quest', reward: '₹250', place: 'Lalbagh Botanical Garden', lat: 12.95, lng: 77.584, start: 'Today, 5:00 PM', startsAt: Date.now() + 2 * 60 * 60_000, min: 2, max: 6, players: ['Neha'], status: 'open', rules: 'Capture a colorful monsoon detail. Do not photograph people without consent. Winner picked for color and composition.', host: 'Isha', creative: true, isDemo: true },
  { id: 'q3', title: 'Street Art Sprint', type: 'Creative', reward: 'No reward', place: 'Church Street', lat: 12.975, lng: 77.604, start: 'Live now', startsAt: Date.now() - 30_000, min: 2, max: 5, players: ['Ravi', 'Mira', 'Sana'], status: 'live', rules: 'Create a 10 second clip inspired by a public mural. No faces without consent.', host: 'Kabir', creative: true, isDemo: true },
  { id: 'q4', title: 'Pixel Picnic Photo Dash', type: 'Photo quest', reward: '₹150', place: 'Demo · Bengaluru', lat: 12.986, lng: 77.601, start: 'Today, 6:15 PM', startsAt: Date.now() + 3 * 60 * 60_000, min: 2, max: 8, players: ['Jo'], status: 'open', rules: 'Capture a playful picnic detail in a public park. No faces without consent.', host: 'Pip Scout', creative: true, isDemo: true },
  { id: 'q5', title: 'The Old Clocktower Riddle', type: 'Treasure hunt', reward: 'No reward', place: 'DEMO · Bengaluru', lat: 12.969, lng: 77.606, start: 'Ended today', startsAt: Date.now() - 60 * 60_000, min: 3, max: 5, players: ['Kai', 'Noor'], status: 'ended', rules: 'Look for clues around public landmarks only.', host: 'Scout HQ', isDemo: true },
];
const tutorialSteps = [
  'Hi, I’m Pip! This map shows quests happening around you.',
  'Tap a pin to see the reward, rules and start time.',
  'Join for free. The quest starts once enough players are in.',
  'Reach the spot, check in and complete the challenge.',
  'Want to host? Drop your own quest here.',
];

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

function friendlyServerError(message: string) {
  const raw = message.trim();
  const lower = raw.toLowerCase();
  if (lower.includes('email address not authorized') || lower.includes('email not authorized')) return 'This email address is not authorized for this staging project. Ask the project administrator to allow it.';
  if (lower.includes('rate limit') || (lower.includes('email') && lower.includes('too many')) || lower.includes('only request this after')) return 'Email sign-in was requested too often. Wait before trying again; the default email service allows only a few messages per hour.';
  if (lower.includes('quest is full')) return 'This quest has reached its player limit.';
  if (lower.includes('too many attempts')) return 'Too many code attempts. Wait 10 minutes before trying again.';
  if (lower.includes('admin access required')) return 'This action is available to an approved Scout HQ admin only.';
  if (lower.includes('move within 100 metres')) return 'You are too far from the quest location. Move closer and try again.';
  if (lower.includes('failed to fetch') || lower.includes('network request failed')) return 'Could not reach the server. Check your connection and try again.';
  if (!raw || lower.includes('internal server error')) return 'The server could not complete that request. Please try again shortly.';
  return raw.replace(/^error:\s*/i, '').replace(/\s*\(code\s+[\w]+\)\s*$/i, '');
}

function questFromFeed(row: Record<string, unknown>, signedInName = ''): Quest {
  const playerCount = Number(row.player_count || 0);
  const joined = Boolean(row.is_joined);
  const players = Array.from({ length: Math.max(0, playerCount - Number(joined)) }, () => 'Scout');
  if (joined) players.push(signedInName || 'You');
  const startsAt = new Date(String(row.starts_at)).getTime();
  const kind = String(row.kind || 'treasure');
  return {
    id: String(row.id), title: String(row.title || 'Quest'), type: kind === 'treasure' ? 'Treasure hunt' : kind === 'photo' ? 'Photo quest' : 'Creative',
    reward: String(row.reward_label || 'No reward'), place: String(row.place_label || 'Public place'),
    lng: Number(row.lng), lat: Number(row.lat), start: new Date(startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), startsAt,
    endsAt: row.ends_at ? new Date(String(row.ends_at)).getTime() : undefined,
    min: Number(row.min_players || 2), max: Number(row.max_players || 8), players,
    status: String(row.status || 'open') as QuestStatus, rules: String(row.rules || ''), winnerRule: String(row.winner_rule || ''), winnerName: String(row.winner_name || ''), winnerReason: String(row.winner_reason || ''), hasWinner: Boolean(row.has_winner), host: String(row.host_name || 'Scout'),
    creative: kind !== 'treasure', isDemo: false, sponsored: false,
    hostId: String(row.host_id || ''), rewardKind: String(row.reward_kind || 'none') as Quest['rewardKind'], rewardStatus: String(row.reward_status || 'not_applicable'), isWinner: Boolean(row.is_winner),
  };
}

function readStoredQuests(): Quest[] {
  try {
    const stored = JSON.parse(localStorage.getItem('dq-quests') || 'null') as Quest[] | null;
    if (!stored) return seedQuests;
    if (!Array.isArray(stored)) return seedQuests;
    const seedIds = new Set(seedQuests.map(quest => quest.id));
    const validStored = stored.filter(isValidQuest).filter(quest => !seedIds.has(quest.id));
    return [...seedQuests, ...validStored].map(quest => ({
      ...quest,
      startsAt: quest.startsAt ?? Date.now() + 60 * 60_000,
      isDemo: quest.isDemo ?? true,
      sponsored: quest.sponsored ?? seedQuests.find(seed => seed.id === quest.id)?.sponsored,
    }));
  }
  catch { return seedQuests; }
}

function distanceKm(a: [number, number], b: [number, number]) {
  const rad = (degrees: number) => degrees * Math.PI / 180;
  const deltaLat = rad(b[1] - a[1]);
  const deltaLng = rad(b[0] - a[0]);
  const value = Math.sin(deltaLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(deltaLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function isValidPoint(point: unknown): point is [number, number] {
  return Array.isArray(point) && point.length >= 2
    && Number.isFinite(point[0]) && Number.isFinite(point[1])
    && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
}

function isValidQuest(quest: unknown): quest is Quest {
  if (!quest || typeof quest !== 'object') return false;
  const value = quest as Partial<Quest>;
  return Number.isFinite(value.lng) && Number.isFinite(value.lat)
    && Math.abs(value.lng as number) <= 180 && Math.abs(value.lat as number) <= 90;
}

function requestCurrentPosition(onSuccess: (point: [number, number]) => void, onUnavailable: () => void) {
  const hostname = window.location.hostname;
  const localSecureHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  if (!navigator.geolocation || (!window.isSecureContext && !localSecureHost)) {
    onUnavailable();
    return;
  }
  try {
    navigator.geolocation.getCurrentPosition(position => {
      const point: [number, number] = [position.coords.longitude, position.coords.latitude];
      if (isValidPoint(point)) onSuccess(point);
      else onUnavailable();
    }, onUnavailable, { maximumAge: 60_000, timeout: 10_000 });
  } catch { onUnavailable(); }
}

function radiusCircle(center: [number, number], radiusKm: number, active: boolean) {
  if (!active || radiusKm >= 10_000) return { type: 'FeatureCollection' as const, features: [] };
  const ring: Array<[number, number]> = [];
  const latitudeRadians = center[1] * Math.PI / 180;
  for (let index = 0; index <= 64; index += 1) {
    const angle = index * 2 * Math.PI / 64;
    const lat = center[1] + radiusKm / 111.32 * Math.sin(angle);
    const lng = center[0] + radiusKm / (111.32 * Math.cos(latitudeRadians)) * Math.cos(angle);
    ring.push([lng, lat]);
  }
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring] } }] };
}

function countdown(quest: Quest, now: number) {
  if (quest.status === 'cancelled') return 'Cancelled';
  if (quest.status === 'ended') return 'Ended';
  if (quest.status === 'live') return 'Live now';
  const remaining = quest.startsAt - now;
  if (remaining <= 0) return quest.players.length >= quest.min ? 'Starting now' : 'Cancelled';
  if (remaining <= 10 * 60_000) return `Starting in ${Math.max(1, Math.ceil(remaining / 60_000))}m`;
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return hours ? `Starts in ${hours}h ${minutes}m` : `Starts in ${minutes}m`;
}

let lastPhotonRequestAt = 0;
async function photon(url: URL) {
  const delay = Math.max(0, 1100 - (Date.now() - lastPhotonRequestAt));
  if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
  lastPhotonRequestAt = Date.now();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Geocoding request failed (${response.status})`);
  return response.json() as Promise<{ features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, string> }> }>;
}

function featureLabel(properties: Record<string, string> = {}) {
  return [properties.name, properties.city || properties.locality, properties.state, properties.country]
    .filter((part, index, all): part is string => Boolean(part) && all.indexOf(part) === index).slice(0, 3).join(', ');
}

async function reversePlace(point: [number, number]) {
  // Round to about 1 km before sending a location label request to Photon.
  const url = new URL('https://photon.komoot.io/reverse');
  url.searchParams.set('lon', point[0].toFixed(2));
  url.searchParams.set('lat', point[1].toFixed(2));
  url.searchParams.set('limit', '1');
  const data = await photon(url);
  return data.features?.[0]?.properties ? featureLabel(data.features[0].properties) : '';
}

function Pip({ pose = 'happy' }: { pose?: string }) {
  return <svg className={`pip ${pose}`} viewBox="0 0 32 36" role="img" aria-label={`Pip the fox scout, ${pose} pose`} shapeRendering="crispEdges">
    <rect x="5" y="1" width="7" height="9" fill="#e87643"/><rect x="6" y="3" width="4" height="5" fill="#ffdc8a"/>
    <rect x="20" y="1" width="7" height="9" fill="#e87643"/><rect x="22" y="3" width="4" height="5" fill="#ffdc8a"/>
    <rect x="5" y="7" width="22" height="17" fill="#e87643"/><rect x="3" y="12" width="26" height="8" fill="#e87643"/>
    <rect x="8" y="12" width="4" height="4" fill="#111"/><rect x="20" y="12" width="4" height="4" fill="#111"/>
    <rect x="14" y="17" width="5" height="4" fill="#fff3cc"/><rect x="15" y="17" width="3" height="2" fill="#111"/>
    <rect x="8" y="23" width="16" height="9" fill="#e87643"/><rect x="6" y="24" width="20" height="4" fill="#4caf6a"/><rect x="9" y="28" width="6" height="3" fill="#4caf6a"/>
    <rect x="24" y="25" width="7" height="7" fill="#ffdc8a" stroke="#111" strokeWidth="1"/><path d="M27.5 26v5M25.5 28.5h4" stroke="#111" strokeWidth="1"/>
    {pose === 'sad' ? <path d="M12 22l2-2h4l2 2" fill="none" stroke="#111" strokeWidth="1"/> : <path d={pose === 'point' ? 'M11 20h3v-2h3v2h4' : 'M12 20h2v1h4v-1h2'} fill="none" stroke="#111" strokeWidth="1"/>}
    {pose === 'point' && <path d="M7 25H4v-2H1v-3h2v2h4z" fill="#e87643" stroke="#111" strokeWidth="1"/>}
  </svg>;
}

function App() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const userMarkerRef = useRef<Marker | null>(null);
  const [quests, setQuests] = useState<Quest[]>(() => supabase ? [] : readStoredQuests());
  const questsRef = useRef(quests);
  questsRef.current = quests;
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);
  const [questFilter, setQuestFilter] = useState<'All' | 'Open' | 'Live' | 'Sponsored'>('All');
  const [panel, setPanel] = useState<Panel>('');
  const [tutorialOpen, setTutorialOpen] = useState(!localStorage.getItem('dq-tutorial'));
  const [tutorialStep, setTutorialStep] = useState(0);
  const [user, setUser] = useState(() => supabase ? '' : localStorage.getItem('dq-user') || '');
  const [userId, setUserId] = useState<string | null>(null);
  const [backendIsAdmin, setIsAdmin] = useState(false);
  const [backendLoading, setBackendLoading] = useState(Boolean(supabase));
  const [backendError, setBackendError] = useState('');
  const [alerts, setAlerts] = useState<Array<{ id: string; challenge_id: string | null; kind: string; created_at: string }>>([]);
  const [nearbyAlertsOn, setNearbyAlertsOn] = useState(false);
  const [toast, setToast] = useState('');
  const [toastPose, setToastPose] = useState<'happy' | 'sad' | 'point'>('happy');
  const [soundOn, setSoundOn] = useState(false);
  const [search, setSearch] = useState('');
  const [center, setCenter] = useState<[number, number]>([77.5946, 12.9716]);
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const [placeName, setPlaceName] = useState('Finding your area…');
  const [hasLocation, setHasLocation] = useState(false);
  const [radius, setRadius] = useState(5);
  const [pickLocation, setPickLocation] = useState(false);
  const [draftPoint, setDraftPoint] = useState<[number, number] | null>(null);
  const [draft, setDraft] = useState<QuestDraft>({ title: '', type: 'Treasure hunt', reward: '', rewardKind: 'none', huntCode: '', start: '', end: '', place: '', min: '3', max: '8', rules: '', winnerRule: '' });
  const [partnerBusinesses, setPartnerBusinesses] = useState<PartnerBusiness[]>([]);
  const [partnerPerkDraft, setPartnerPerkDraft] = useState<PartnerPerkDraft>({ businessId: '', checkinTitle: '', checkinTerms: '', checkinClaims: '100', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
  const [partnerAdminOpen, setPartnerAdminOpen] = useState(false);
  const [createStep, setCreateStep] = useState(0);
  const [showDemoHere, setShowDemoHere] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());
  const cancelledNotices = useRef(new Set<string>());
  const sharedQuestOpened = useRef(false);
  const [uploadName, setUploadName] = useState('');
  const mapStateRef = useRef({ center, radius, hasLocation, userPosition });
  mapStateRef.current = { center, radius, hasLocation, userPosition };

  async function refreshLiveQuests(signedInName = user) {
    if (!supabase) return;
    setBackendLoading(true);
    const { data, error } = await supabase.from('challenge_feed').select('*').order('starts_at');
    if (error) setBackendError('Could not load live quests. Check the Supabase setup and connection.');
    else {
      setBackendError('');
      const questRows = (data || []).map((row: Record<string, unknown>) => questFromFeed(row, signedInName));
      const perkResult = questRows.length ? await supabase.rpc('get_quest_perks', { p_challenge_ids: questRows.map(quest => quest.id) }) : { data: [], error: null };
      const perks = perkResult.error ? [] : (perkResult.data || []) as QuestPerk[];
      setQuests(questRows.map(quest => { const questPerks = perks.filter(perk => perk.challenge_id === quest.id); return { ...quest, perks: questPerks, sponsored: questPerks.length > 0 }; }));
    }
    setBackendLoading(false);
  }

  async function refreshPendingQuests() {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('pending_challenges');
    if (!error) {
      setIsAdmin(true);
      const pending = (data || []).map((row: Record<string, unknown>) => ({ ...questFromFeed(row, user), status: 'pending' as const }));
      setQuests(current => [...current.filter(quest => quest.status !== 'pending'), ...pending]);
    } else setIsAdmin(false);
  }

  async function refreshAlerts(forUserId: string | null = userId) {
    if (!supabase || !forUserId) { setAlerts([]); return; }
    const { data } = await supabase.from('in_app_alerts').select('id,challenge_id,kind,created_at').is('read_at', null).order('created_at', { ascending: false }).limit(30);
    setAlerts((data || []) as typeof alerts);
  }

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    type AuthSession = Awaited<ReturnType<typeof client.auth.getSession>>['data']['session'];
    async function applySession(session: AuthSession) {
      if (!active) return;
      const authUser = session?.user;
      const displayName = String(authUser?.user_metadata?.display_name || authUser?.email?.split('@')[0] || 'Scout');
      setUser(authUser ? displayName : '');
      setUserId(authUser?.id || null);
      if (authUser) {
        const { data: alertsEnabled } = await client.rpc('nearby_alerts_enabled');
        if (active) setNearbyAlertsOn(Boolean(alertsEnabled));
        const { data: shops } = await client.rpc('my_businesses');
        if (active) setPartnerBusinesses((shops || []) as PartnerBusiness[]);
      } else { setNearbyAlertsOn(false); setPartnerBusinesses([]); }
      if (authUser?.user_metadata?.birth_date) {
        const { error } = await client.rpc('complete_profile', { p_display_name: displayName, p_birth_date: authUser.user_metadata.birth_date });
        if (error && active) {
          setBackendError('Your account profile could not be verified. You must be 18 or older.');
          setUser(''); setUserId(null); setIsAdmin(false); setBackendLoading(false);
          await client.auth.signOut();
          return;
        }
      }
      await refreshLiveQuests(displayName);
      if (authUser) await refreshPendingQuests(); else setIsAdmin(false);
      await refreshAlerts(authUser?.id || null);
    }
    void client.auth.getSession().then(({ data }) => applySession(data.session)).catch(() => setBackendError('Could not read your sign-in session.'));
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => { window.setTimeout(() => { void applySession(session); }, 0); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const timer = window.setInterval(() => { void refreshLiveQuests(); void refreshAlerts(); }, 20_000);
    return () => window.clearInterval(timer);
  }, [userId]);

  useEffect(() => {
    requestCurrentPosition(async point => {
      setCenter(point);
      setUserPosition(point);
      setHasLocation(true);
      mapRef.current?.flyTo({ center: point, zoom: 13 });
      try { setPlaceName(await reversePlace(point) || 'Near you'); }
      catch { setPlaceName('Near you'); }
    }, () => { setUserPosition(null); setHasLocation(false); setPlaceName('Location unavailable · Search a city'); });
  }, []);

  useEffect(() => {
    if (sharedQuestOpened.current) return;
    const id = new URLSearchParams(window.location.search).get('quest');
    if (!id) return;
    const quest = quests.find(item => item.id === id);
    if (quest) { sharedQuestOpened.current = true; setSelectedQuest(quest); setPanel('quest'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quests]);

  useEffect(() => {
    for (const quest of quests) {
      if (quest.status === 'cancelled' && !cancelledNotices.current.has(quest.id)) {
        cancelledNotices.current.add(quest.id);
        notify(`Pip: “${quest.title}” was cancelled because too few scouts joined.`, 'sad');
      }
    }
  }, [quests]);

  useEffect(() => { if (!supabase) localStorage.setItem('dq-quests', JSON.stringify(quests)); }, [quests]);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;
    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container: mapContainer.current,
        center: isValidPoint(center) ? center : [77.5946, 12.9716],
        zoom: 13,
        style: 'https://tiles.openfreemap.org/styles/dark',
      });
    } catch (error) {
      console.error('Map failed to initialize; the rest of DropQuest remains available.', error);
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.on('styleimagemissing', ({ id }) => {
      if (map.hasImage(id)) return;
      const ink = [11, 26, 51, 255];
      const land = [14, 51, 82, 255];
      map.addImage(id, { width: 2, height: 2, data: new Uint8Array([...land, ...ink, ...ink, ...land]) });
    });
    map.on('style.load', () => {
      try {
        applyDropQuestMapStyle(map);
        addRadiusLayer(map);
        syncMapDecoration(map, mapStateRef.current.center, mapStateRef.current.radius, mapStateRef.current.hasLocation);
      } catch (error) { console.error('Map styling failed.', error); }
    });
    map.on('load', () => {
      try {
        syncMarkers(map, questsRef.current.filter(quest => isValidQuest(quest) && (!mapStateRef.current.hasLocation || mapStateRef.current.radius >= 10_000 || distanceKm(mapStateRef.current.center, [quest.lng, quest.lat]) <= mapStateRef.current.radius)), selectedQuest?.id);
        syncUserMarker(map, mapStateRef.current.userPosition);
      } catch (error) { console.error('Map markers failed to update.', error); }
    });
    map.on('click', event => {
      if (!pickLocationRef.current || !event?.lngLat || !Number.isFinite(event.lngLat.lng) || !Number.isFinite(event.lngLat.lat)) return;
      const point: [number, number] = [event.lngLat.lng, event.lngLat.lat];
      setDraftPoint(point);
      setCenter(point);
      setHasLocation(true);
      setPickLocation(false);
      void reversePlace(point).then(label => {
        if (label) {
          setPlaceName(label);
          setDraft(current => ({ ...current, place: label }));
        }
        setPanel('create');
      }).catch(() => setPanel('create'));
    });
    return () => { markersRef.current.forEach(marker => marker.remove()); markersRef.current.clear(); userMarkerRef.current?.remove(); userMarkerRef.current = null; map.remove(); mapRef.current = null; };
    // Map setup is intentionally one-time; quest pins are refreshed by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickLocationRef = useRef(false);
  pickLocationRef.current = pickLocation;
  useEffect(() => {
    const map = mapRef.current;
    if (map) syncMarkers(map, quests.filter(quest => isValidQuest(quest) && (!hasLocation || radius >= 10_000 || distanceKm(center, [quest.lng, quest.lat]) <= radius)), selectedQuest?.id);
  }, [quests, center, radius, hasLocation, selectedQuest?.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    syncUserMarker(map, userPosition);
    syncMapDecoration(map, center, radius, hasLocation);
  }, [center, radius, hasLocation, userPosition]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      setQuests(current => {
        let changed = false;
        const next = current.map(quest => {
          if (quest.status !== 'open' || quest.startsAt > now) return quest;
          changed = true;
          const status: QuestStatus = quest.players.length >= quest.min ? 'live' : 'cancelled';
          return { ...quest, status };
        });
        return changed ? next : current;
      });
      setSelectedQuest(current => current && current.status === 'open' && current.startsAt <= now
        ? { ...current, status: current.players.length >= current.min ? 'live' : 'cancelled' }
        : current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  function syncMarkers(map: MapLibreMap, items: Quest[], selectedId?: string) {
    const visible = items.filter(quest => isValidQuest(quest) && quest.status !== 'pending');
    const ids = new Set(visible.map(quest => quest.id));
    for (const [id, marker] of markersRef.current) {
      if (!ids.has(id)) { marker.remove(); markersRef.current.delete(id); }
    }
    for (const quest of visible) {
      try {
      let marker = markersRef.current.get(quest.id);
      if (!marker) {
        const element = document.createElement('button');
        element.type = 'button';
        marker = new Marker({ element }).setLngLat([quest.lng, quest.lat]).addTo(map);
        markersRef.current.set(quest.id, marker);
      }
      const element = marker.getElement();
      element.className = `map-pin ${quest.sponsored ? 'sponsored' : quest.status}${quest.id === selectedId ? ' selected' : ''}${quest.isDemo ? ' demo-pin' : ''}`;
      element.textContent = quest.sponsored ? '★' : quest.status === 'open' ? '⚑' : quest.status === 'live' ? 'ϟ' : quest.status === 'cancelled' || quest.status === 'ended' ? '×' : '★';
      element.setAttribute('aria-label', quest.title);
      element.title = quest.title;
      element.onclick = () => { setSelectedQuest(quest); setPanel('quest'); };
      marker.setLngLat([quest.lng, quest.lat]);
      } catch (error) { console.error(`Quest marker failed for ${quest.id}.`, error); }
    }
  }

  function applyDropQuestMapStyle(map: MapLibreMap) {
    for (const layer of map.getStyle().layers) {
      const id = layer.id.toLowerCase();
      try {
        if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', '#0B1A33');
        if (layer.type === 'fill') {
          const color = /water|river|lake|ocean|sea/.test(id) ? '#0B1A33'
            : /park|grass|wood|forest|garden|pitch|nature|landcover/.test(id) ? '#174334' : '#0E3352';
          map.setPaintProperty(layer.id, 'fill-color', color);
        }
        if (layer.type === 'line' && /road|street|transport|bridge|tunnel/.test(id)) {
          map.setPaintProperty(layer.id, 'line-color', '#4D83A8');
        }
        if (layer.type === 'symbol') {
          map.setPaintProperty(layer.id, 'text-color', '#E8F4FF');
          map.setPaintProperty(layer.id, 'text-halo-color', '#0B1A33');
          map.setPaintProperty(layer.id, 'text-halo-width', 1.2);
        }
      } catch { /* Some remote style layers do not expose each paint property. */ }
    }
  }

  function addRadiusLayer(map: MapLibreMap) {
    if (map.getSource('dq-radius')) return;
    map.addSource('dq-radius', { type: 'geojson', data: radiusCircle(center, radius, hasLocation) });
    const firstSymbol = map.getStyle().layers.find(layer => layer.type === 'symbol')?.id;
    map.addLayer({ id: 'dq-radius-fill', type: 'fill', source: 'dq-radius', paint: { 'fill-color': '#6EC1F0', 'fill-opacity': 0.09 } }, firstSymbol);
    map.addLayer({ id: 'dq-radius-line', type: 'line', source: 'dq-radius', paint: { 'line-color': '#6EC1F0', 'line-width': 2, 'line-opacity': 0.42 } }, firstSymbol);
  }

  function syncUserMarker(map: MapLibreMap, position: [number, number] | null) {
    userMarkerRef.current?.remove();
    userMarkerRef.current = null;
    if (!isValidPoint(position)) return;
    const element = document.createElement('span');
    element.className = 'user-position';
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', 'Your location');
    userMarkerRef.current = new Marker({ element, anchor: 'center' }).setLngLat(position).addTo(map);
  }

  function syncMapDecoration(map: MapLibreMap, point: [number, number], km: number, active: boolean) {
    if (!map.isStyleLoaded()) return;
    const source = map.getSource('dq-radius') as GeoJSONSource | undefined;
    if (!source) return;
    source.setData(radiusCircle(point, km, active));
  }

  function playChip(pose: 'happy' | 'sad' | 'point' = 'happy', force = false) {
    if (!soundOn && !force) return;
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const notes = pose === 'sad' ? [330, 247] : pose === 'point' ? [523, 659] : [523, 784, 1047];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.035, context.currentTime + index * .09);
      gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + index * .09 + .075);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(context.currentTime + index * .09);
      oscillator.stop(context.currentTime + index * .09 + .08);
    });
    window.setTimeout(() => void context.close(), 500);
  }

  function notify(message: string, pose: 'happy' | 'sad' | 'point' = 'happy') {
    setToast(message);
    setToastPose(pose);
    playChip(pose);
    window.setTimeout(() => setToast(''), 2600);
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    if (next) playChip('point', true);
  }

  async function shareQuest(quest: Quest) {
    const link = new URL(window.location.href);
    link.search = '';
    link.searchParams.set('quest', quest.id);
    try { await navigator.clipboard.writeText(link.toString()); notify('Quest link copied! Share your demo quest.'); }
    catch { notify(`Copy this quest link: ${link.toString()}`, 'point'); }
  }

  async function shareQuestCard(quest: Quest) {
    const url = new URL(window.location.href); url.search = ''; url.searchParams.set('quest', quest.id);
    const text = `DropQuest · Quest complete! I played ${quest.title} in ${quest.place}. Join a quest near you for free.`;
    try {
      if (navigator.share) await navigator.share({ title: 'Quest complete!', text, url: url.toString() });
      else await navigator.clipboard.writeText(`${text}\n${url.toString()}`);
      notify('Quest card ready to share!');
    } catch { notify('Quest complete — share card is ready when you are.', 'point'); }
  }

  function updateQuest(id: string, transform: (quest: Quest) => Quest) {
    setQuests(current => current.map(quest => quest.id === id ? transform(quest) : quest));
  }

  async function followHost(quest: Quest) {
    if (!user) { setPanel('login'); notify('Sign in to follow this host.'); return; }
    if (supabase && quest.hostId) {
      const { error } = await supabase.rpc('follow_host', { p_host_id: quest.hostId, p_follow: true });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
    }
    notify(`Following ${quest.host}. New approved quests will appear in your alerts.`, 'point');
  }

  async function toggleNearbyAlerts() {
    if (!supabase || !userId) { notify('Sign in to set private nearby alerts.'); return; }
    if (nearbyAlertsOn) {
      const { error } = await supabase.rpc('clear_nearby_alert_area');
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      setNearbyAlertsOn(false); notify('Nearby location alerts are off.'); return;
    }
    requestCurrentPosition(async point => {
      const { error } = await supabase!.rpc('set_nearby_alert_area', { p_lat: point[1], p_lng: point[0], p_radius_km: Math.min(radius, 100) });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      setNearbyAlertsOn(true); notify('Nearby alerts are on. Your exact alert area is private.');
    }, () => notify('Allow location access over HTTPS to turn on nearby alerts.', 'sad'));
  }

  async function handleRewardAction(quest: Quest, action: 'paid' | 'confirm' | 'dispute') {
    if (!supabase) { notify('Reward tracking is available for approved live quests only.'); return; }
    if (action === 'dispute' && (quest.rewardKind !== 'money' || !['winner_declared', 'host_marked_paid'].includes(quest.rewardStatus || ''))) {
      notify('Only an unpaid money reward can be disputed.', 'sad');
      return;
    }
    const result = action === 'paid'
      ? await supabase.rpc('mark_reward_paid', { p_challenge_id: quest.id })
      : await supabase.rpc('confirm_reward', { p_challenge_id: quest.id, p_received: action === 'confirm', p_note: action === 'dispute' ? 'Winner reports the promised reward was not received.' : null });
    if (result.error) { notify(friendlyServerError(result.error.message), 'sad'); return; }
    await refreshLiveQuests();
    notify(action === 'dispute' ? 'Reward dispute sent to Scout HQ.' : action === 'paid' ? 'Host marked the reward paid.' : 'Reward receipt confirmed.');
  }

  async function submitReport(reason: string) {
    if (supabase && selectedQuest) {
      const { error } = await supabase.rpc('create_report', { p_challenge_id: selectedQuest.id, p_target_user_id: selectedQuest.hostId || null, p_reason: reason });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
    }
    setPanel(''); notify('Report sent to Scout HQ. Thanks for helping keep quests safe.', 'point');
  }

  async function selectCreativeWinner(winnerId: string, reason: string, adminDecision = false) {
    if (!supabase || !selectedQuest) return;
    const { data, error } = await supabase.rpc(adminDecision ? 'admin_select_winner' : 'select_winner', { p_challenge_id: selectedQuest.id, p_winner_id: winnerId, p_reason: reason });
    if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
    setSelectedQuest(current => current ? { ...current, status: 'ended', isWinner: userId === winnerId, hasWinner: true, winnerName: String(data?.winner_name || 'Selected scout'), winnerReason: String(data?.winner_reason || reason.trim()), rewardStatus: current.rewardStatus && current.rewardStatus !== 'not_applicable' ? 'winner_declared' : current.rewardStatus } : current);
    await refreshLiveQuests(); await refreshPendingQuests(); setPanel('quest'); setConfetti(true); window.setTimeout(() => setConfetti(false), 2600);
    notify('Pip: “Winner declared. Nice work, scouts!”', 'point');
  }

  async function joinQuest(quest: Quest) {
    if (!user) { setPanel('login'); notify('Sign in to join this quest'); return; }
    if (supabase) {
      const { error } = await supabase.rpc('join_challenge', { p_challenge_id: quest.id });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      await refreshLiveQuests();
      notify('Quest joined! Pip is cheering you on.');
      return;
    }
    const walkIn = Boolean(quest.perks?.length && quest.endsAt && quest.endsAt > Date.now() && ['open', 'live', 'ended'].includes(quest.status));
    if (quest.startsAt <= Date.now() && !walkIn) { notify('This quest is no longer accepting scouts.'); return; }
    if (quest.players.length >= quest.max) { notify('This quest is full.'); return; }
    if (quest.players.includes(user)) { notify('You are already on this quest'); return; }
    const players = [...quest.players, user];
    const status: QuestStatus = quest.startsAt <= Date.now() ? 'live' : quest.status;
    updateQuest(quest.id, current => ({ ...current, players, status }));
    setSelectedQuest({ ...quest, players, status });
    notify(players.length >= quest.min ? 'You’re in! The quest opens at its start time.' : 'Quest joined! Pip is cheering you on.');
  }

  async function earnedPerkMessage(quest: Quest): Promise<string> {
    if (!supabase || !userId || !quest.perks?.length) return '';
    const { data, error } = await supabase.rpc('my_coupons');
    if (error) return '';
    const earned = (data || []).filter((coupon: { quest_title?: string; status?: string }) => coupon.quest_title === quest.title && coupon.status === 'issued');
    return earned.length ? `You earned ${earned.map((coupon: { title?: string }) => coupon.title || 'a partner perk').join(' and ')}. Open My Coupons for the one-time code.` : '';
  }

  async function createQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const type = draft.type;
    const min = Number(draft.min);
    const max = Number(draft.max);
    const startsAt = new Date(draft.start).getTime();
    const endsAt = new Date(draft.end).getTime();
    if (!Number.isFinite(startsAt) || startsAt <= Date.now()) { notify('Choose a start time in the future.'); return; }
    if (!Number.isFinite(endsAt) || endsAt <= startsAt) { notify('Choose an end time after the start time.'); return; }
    if (!type.toLowerCase().includes('treasure') && draft.winnerRule.trim().length < 8) { notify('Add the judging criteria before submitting.'); return; }
    if (min > max) { notify('Minimum scouts must not exceed maximum scouts.'); return; }
    if (draft.rewardKind === 'voucher' && (draft.reward.trim().length < 3 || draft.reward.trim().length > 60)) { notify('Describe the sponsor voucher in 3 to 60 characters.'); return; }
    const requestedPerks = [
      { tier: 'checkin', title: partnerPerkDraft.checkinTitle, terms: partnerPerkDraft.checkinTerms, claims: partnerPerkDraft.checkinClaims, days: partnerPerkDraft.checkinDays },
      { tier: 'winner', title: partnerPerkDraft.winnerTitle, terms: partnerPerkDraft.winnerTerms, claims: partnerPerkDraft.winnerClaims, days: partnerPerkDraft.winnerDays },
    ].filter(perk => perk.title.trim());
    if (requestedPerks.length && !partnerPerkDraft.businessId) { notify('Choose the partner shop for these perks.'); return; }
    if (requestedPerks.some(perk => perk.title.trim().length < 3 || perk.title.trim().length > 80 || perk.terms.length > 500 || Number(perk.claims) < 1 || Number(perk.claims) > 1000 || Number(perk.days) < 1 || Number(perk.days) > 90)) { notify('Check perk title, terms, coupon limit and validity days.'); return; }
    if (supabase) {
      const point = draftPoint || center;
      const rewardKind = draft.rewardKind;
      const rewardLabel = rewardKind === 'none' ? 'No reward' : rewardKind === 'badge' ? 'Scout badge' : draft.reward.trim();
      const { data: challengeId, error } = await supabase.rpc('create_challenge', {
        p_title: draft.title.trim(), p_kind: type.toLowerCase().includes('treasure') ? 'treasure' : type.toLowerCase().includes('photo') ? 'photo' : 'creative',
        p_reward_label: rewardLabel, p_reward_kind: rewardKind, p_place_label: draft.place.trim(),
        p_reward_amount: null, p_currency: null, p_country_code: null,
        p_lat: point[1], p_lng: point[0], p_starts_at: new Date(startsAt).toISOString(),
        p_min_players: min, p_max_players: max, p_rules: draft.rules.trim(), p_winner_rule: type.toLowerCase().includes('treasure') ? 'First checked-in participant to submit the correct clue code' : draft.winnerRule.trim(), p_ends_at: new Date(endsAt).toISOString(), p_hunt_code: draft.huntCode.trim() || null,
      });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      let perkFailure = false;
      for (const perk of requestedPerks) {
        const result = await supabase.rpc('set_quest_perk', { p_challenge_id: String(challengeId), p_business_id: partnerPerkDraft.businessId, p_tier: perk.tier, p_title: perk.title.trim(), p_terms: perk.terms.trim(), p_max_claims: Number(perk.claims), p_valid_days: Number(perk.days) });
        if (result.error) { perkFailure = true; notify(`Quest submitted, but a perk could not be saved: ${friendlyPerkError(result.error.message)} Open My Quests to retry while it is pending.`, 'sad'); }
      }
      setDraftPoint(null);
      setDraft({ title: '', type: 'Treasure hunt', reward: '', rewardKind: 'none', huntCode: '', start: '', end: '', place: '', min: '3', max: '8', rules: '', winnerRule: '' });
      setPartnerPerkDraft({ businessId: '', checkinTitle: '', checkinTerms: '', checkinClaims: '100', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
      await refreshPendingQuests();
      setPanel('myquests');
      if (!perkFailure) notify('Quest submitted · Waiting for approval.');
      return;
    }
    const quest: Quest = {
      id: crypto.randomUUID(), title: draft.title, type,
      reward: draft.rewardKind === 'none' ? 'No reward' : draft.rewardKind === 'badge' ? 'Scout badge' : draft.reward.trim(), rewardKind: draft.rewardKind, place: draft.place,
      lat: (draftPoint || center)[1], lng: (draftPoint || center)[0],
      start: new Date(startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), startsAt, endsAt, min, max,
      players: [], status: 'pending', rules: draft.rules, winnerRule: type.toLowerCase().includes('treasure') ? 'First checked-in participant to submit the correct clue code' : draft.winnerRule.trim(), host: user || 'Demo Scout',
      creative: type.toLowerCase().includes('photo') || type.toLowerCase().includes('creative'),
      isDemo: true, demoCode: type.toLowerCase().includes('treasure') ? draft.huntCode.trim().toUpperCase() : undefined,
    };
    setQuests(current => [...current, quest]);
    setDraftPoint(null);
    setDraft({ title: '', type: 'Treasure hunt', reward: '', rewardKind: 'none', huntCode: '', start: '', end: '', place: '', min: '3', max: '8', rules: '', winnerRule: '' });
    setPanel('');
    notify('Submitted for scout approval.');
  }

  async function searchCity() {
    const query = search.trim();
    if (!query) return;
    try {
      const url = new URL('https://photon.komoot.io/api/');
      url.searchParams.set('q', query);
      url.searchParams.set('limit', '1');
      const result = await photon(url);
      const feature = result.features?.[0];
      const destination = feature?.geometry?.coordinates;
      const label = feature?.properties ? featureLabel(feature.properties) : '';
      if (!isValidPoint(destination) || !label) { notify('Place not found. Try a city or landmark name.'); return; }
      setCenter(destination);
      setPlaceName(label);
      setHasLocation(true);
      mapRef.current?.flyTo({ center: destination, zoom: 12 });
      notify(`Showing quests near ${label}`);
    } catch { notify('Place search is unavailable right now. Try again shortly.'); }
  }

  function locateMe() {
    requestCurrentPosition(point => {
      setCenter(point);
      setUserPosition(point);
      setHasLocation(true);
      mapRef.current?.flyTo({ center: point, zoom: 14 });
      void reversePlace(point).then(label => setPlaceName(label || 'Near you')).catch(() => setPlaceName('Near you'));
    }, () => { setUserPosition(null); setHasLocation(false); notify('Location unavailable — search a city instead'); });
  }

  function requestCreate() {
    if (!user) { setPanel('login'); notify('Sign in before creating a quest.'); return; }
    setDraftPoint(null);
    setCreateStep(0);
    setPanel('create');
  }

  function closeTutorial() {
    setTutorialOpen(false);
    localStorage.setItem('dq-tutorial', '1');
  }

  const demoQuestsHere = showDemoHere ? seedQuests.map((quest, index) => ({ ...quest, isDemo: true, place: `DEMO · ${placeName}`, lng: center[0] + (index - 1) * .009, lat: center[1] + ((index % 2) ? .006 : -.006) })) : quests;
  const nearbyQuests = demoQuestsHere.filter(quest => isValidQuest(quest) && quest.status !== 'pending' && (!hasLocation || radius >= 10_000 || distanceKm(center, [quest.lng, quest.lat]) <= radius));
  const filteredQuests = nearbyQuests.filter(quest => ((quest.status === 'open' || quest.status === 'live') || (quest.status === 'ended' && Boolean(quest.perks?.length && quest.endsAt && quest.endsAt > clockNow))) && (questFilter === 'All' || (questFilter === 'Open' && quest.status === 'open') || (questFilter === 'Live' && quest.status === 'live') || (questFilter === 'Sponsored' && Boolean(quest.perks?.length))));
  const isAdmin = supabase ? backendIsAdmin : user.toLowerCase() === 'admin';

  return (
    <main className="shell">
      <Header user={user} soundOn={soundOn} alertCount={alerts.length} onHost={requestCreate} onPartner={() => setPanel('partner')} onAlerts={() => setPanel('alerts')} onToggleSound={toggleSound} onAccount={() => setPanel(user ? 'profile' : 'login')} />
      <section className="game">
        <MapPanel
          mapContainer={mapContainer} quests={filteredQuests} search={search} onSearchChange={setSearch} demoMode={!supabase} backendLoading={backendLoading} backendError={backendError} onRetry={() => void refreshLiveQuests()}
          placeName={placeName} hasLocation={hasLocation} radius={radius} onRadius={setRadius} pickLocation={pickLocation} onCancelPick={() => setPickLocation(false)}
          filter={questFilter} onFilter={setQuestFilter}
          onSelectPlace={(point, label) => { setCenter(point); setPlaceName(label); setHasLocation(true); setSearch(label); mapRef.current?.flyTo({ center: point, zoom: 12 }); }}
          onShowDemo={() => { setShowDemoHere(true); setQuestFilter('All'); }}
          onHost={requestCreate}
          onSearch={searchCity} onLocate={locateMe}
          onTips={() => { setPanel('tutorial'); setTutorialStep(0); }}
        />
        <QuestBoard quests={filteredQuests} isAdmin={isAdmin} user={user} now={clockNow} center={center} selectedQuestId={selectedQuest?.id} onCreate={requestCreate} onQuest={quest => { setSelectedQuest(quest); setPanel('quest'); }} onShare={shareQuest} onTips={() => { setPanel('tutorial'); setTutorialStep(0); }} onAdmin={() => setPanel('admin')} />
      </section>
      {(panel || tutorialOpen) && (
        <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) { setPanel(''); if (tutorialOpen) closeTutorial(); } }}>
          <section className={`modal ${panel === 'quest' ? 'quest-modal' : ''}`}>
            <button className="close" onClick={() => { setPanel(''); if (tutorialOpen) closeTutorial(); }} aria-label="Close">×</button>
            {tutorialOpen && !panel ? <Tutorial step={tutorialStep} onStep={setTutorialStep} onClose={closeTutorial} /> : null}
            {panel === 'tutorial' && <Tutorial step={tutorialStep} onStep={setTutorialStep} onClose={() => setPanel('')} />}
            {panel === 'quest' && selectedQuest && <QuestDetails quest={selectedQuest} user={user} userId={userId} onJoin={() => joinQuest(selectedQuest)} onPlay={() => setPanel('play')} onReport={() => setPanel('report')} onShare={() => shareQuest(selectedQuest)} onPoster={() => setPanel('poster')} onFollow={() => followHost(selectedQuest)} onBlock={async () => {
              if (!user) { setPanel('login'); notify('Sign in to block a host.'); return; }
              if (supabase && selectedQuest.hostId) { const { error } = await supabase.rpc('block_user', { p_target_id: selectedQuest.hostId, p_block: true }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } }
              setPanel(''); notify(`You blocked ${selectedQuest.host}. Their quests will be hidden from you.`);
            }} onJudge={() => setPanel('judge')} onRewardAction={action => handleRewardAction(selectedQuest, action)} now={clockNow} />}
            {panel === 'login' && <LoginPanel backendEnabled={Boolean(supabase)} onLogin={async (name, email, birthDate) => {
              if (supabase) {
                const { error } = await supabase.auth.signInWithOtp({ email, options: { data: { display_name: name, birth_date: birthDate }, emailRedirectTo: window.location.origin } });
                if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
                setPanel(''); notify('Check your email for a secure sign-in link.');
              } else {
                setUser(name); localStorage.setItem('dq-user', name); setPanel(''); notify(`Welcome aboard, ${name}!`);
              }
            }} />}
            {panel === 'create' && <CreatePanel draft={draft} step={createStep} onStep={setCreateStep} onDraft={value => setDraft(current => ({ ...current, ...value }))} businesses={partnerBusinesses} perkValues={partnerPerkDraft} onPerkDraft={value => setPartnerPerkDraft(current => ({ ...current, ...value }))} onPickLocation={() => { setPanel(''); setPickLocation(true); }} onSubmit={createQuest} />}
            {panel === 'play' && selectedQuest && <CheckInPanel quest={selectedQuest} onVerified={async point => {
              if (supabase) {
                const { error } = await supabase.rpc('check_in', { p_challenge_id: selectedQuest.id, p_lat: point[1], p_lng: point[0] });
                if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
              }
              const perkMessage = await earnedPerkMessage(selectedQuest);
              if (selectedQuest.hasWinner) { setPanel('quest'); notify(perkMessage || 'Check-in verified. The winner is already decided, so clue entry is closed.', perkMessage ? 'point' : 'happy'); return; }
              setPanel(selectedQuest.creative ? 'upload' : 'code'); notify(perkMessage || 'Location verified!', perkMessage ? 'point' : 'happy');
            }} onBack={() => setPanel('quest')} notify={notify} />}
            {panel === 'code' && selectedQuest && <CodePanel challengeId={selectedQuest.id} expectedCode={selectedQuest.demoCode} onWrong={() => notify('Pip: “That code doesn’t match. Check the clue and try again.”', 'sad')} onComplete={async winner => {
              if (supabase) await refreshLiveQuests();
      const winningQuest = selectedQuest;
      setSelectedQuest(current => current ? { ...current, status: 'ended', isWinner: true, hasWinner: true, winnerName: winner?.name || user, winnerReason: winner?.reason || 'First checked-in participant to submit the correct clue code', rewardStatus: current.rewardStatus && current.rewardStatus !== 'not_applicable' ? 'winner_declared' : current.rewardStatus } : current);
      const perkMessage = await earnedPerkMessage(winningQuest);
              setPanel('result'); setConfetti(true); notify('Pip: “You found it! Quest won!”'); window.setTimeout(() => setConfetti(false), 2600);
      if (perkMessage) notify(perkMessage, 'point');
            }} />}
            {panel === 'upload' && selectedQuest && <UploadPanel name={uploadName} onChange={name => setUploadName(name)} onComplete={async file => {
              if (supabase && userId) {
                const extension = file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
                const objectPath = `${selectedQuest.id}/${userId}/${crypto.randomUUID()}.${extension}`;
                const { error: uploadError } = await supabase.storage.from('quest-submissions').upload(objectPath, file, { upsert: false, contentType: file.type });
                if (uploadError) { notify(friendlyServerError(uploadError.message), 'sad'); return; }
                const { error } = await supabase.rpc('register_submission', { p_challenge_id: selectedQuest.id, p_object_path: objectPath });
                if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
              }
              setPanel('quest'); notify('Pip: “Your entry is sent to the host for judging.”', 'point');
            }} />}
            {panel === 'result' && selectedQuest && <ResultPanel quest={selectedQuest} onShare={() => shareQuestCard(selectedQuest)} onReplay={() => {
              const next = quests.find(quest => quest.id !== selectedQuest.id && quest.type === selectedQuest.type && (quest.status === 'open' || quest.status === 'live'));
              if (next) { setSelectedQuest(next); setPanel('quest'); } else { setPanel(''); notify('Keep exploring the map for another quest.'); }
            }} onRate={async score => {
              if (supabase) { const { error } = await supabase.rpc('rate_host', { p_challenge_id: selectedQuest.id, p_score: score, p_note: null }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } }
              notify('Thanks for rating this scout!');
            }} />}
            {panel === 'report' && selectedQuest && <ReportPanel quest={selectedQuest} onCancel={() => setPanel('quest')} onSubmit={submitReport} />}
            {panel === 'judge' && selectedQuest && <JudgePanel quest={selectedQuest} isAdmin={isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000} onPick={(winnerId, reason) => selectCreativeWinner(winnerId, reason, isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000)} />}
            {panel === 'leaderboard' && <LeaderboardPanel city={placeName} />}
            {panel === 'alerts' && <AlertsPanel alerts={alerts} quests={quests} onOpen={async alert => {
              if (supabase) await supabase.from('in_app_alerts').update({ read_at: new Date().toISOString() }).eq('id', alert.id);
              await refreshAlerts();
              const quest = quests.find(item => item.id === alert.challenge_id);
              if (quest) {
                setSelectedQuest(quest);
                if (alert.kind === 'quest_won') { setPanel('result'); setConfetti(true); window.setTimeout(() => setConfetti(false), 2600); const perkMessage = await earnedPerkMessage(quest); if (perkMessage) notify(perkMessage, 'point'); }
                else setPanel('quest');
              } else setPanel('');
            }} />}
            {panel === 'profile' && <ProfilePanel user={user} quests={quests} userId={userId} hasShop={partnerBusinesses.length > 0} onMyShop={() => setPanel('shop')} onMyQuests={() => setPanel('myquests')} onCoupons={() => setPanel('coupons')} nearbyAlertsOn={nearbyAlertsOn} onToggleNearbyAlerts={toggleNearbyAlerts} onSignOut={async () => { if (supabase) await supabase.auth.signOut(); setUser(''); setUserId(null); setPartnerBusinesses([]); localStorage.removeItem('dq-user'); setPanel(''); }} />}
            {panel === 'partner' && <PartnerRequestPanel client={supabase} signedIn={Boolean(userId || (!supabase && user))} onSignIn={() => setPanel('login')}/>}
            {panel === 'shop' && <MyShopPanel client={supabase}/>}
            {panel === 'coupons' && <MyCouponsPanel client={supabase}/>}
            {panel === 'myquests' && <MyQuestsPanel client={supabase} businesses={partnerBusinesses}/>}
            {panel === 'poster' && selectedQuest && <QuestPosterPanel title={selectedQuest.title} place={selectedQuest.place} questId={selectedQuest.id}/>}
            {panel === 'admin' && isAdmin && <><AdminPanel quests={quests} onReviewWinner={id => { const quest = quests.find(item => item.id === id); if (quest) { setSelectedQuest(quest); setPanel('judge'); } }} onApprove={async id => {
              if (supabase) { const { error } = await supabase.rpc('approve_challenge', { p_challenge_id: id, p_approve: true }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } await refreshLiveQuests(); await refreshPendingQuests(); }
              else updateQuest(id, quest => ({ ...quest, status: 'open' }));
              setPanel(''); notify('Quest approved and added to the map.');
            }} onReject={async id => {
              if (supabase) { const { error } = await supabase.rpc('approve_challenge', { p_challenge_id: id, p_approve: false }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } await refreshPendingQuests(); }
              else setQuests(current => current.filter(quest => quest.id !== id));
              notify('Quest rejected.');
            }} onModerateReport={async (id, blockTarget) => {
              if (supabase) { const { error } = await supabase.rpc('moderate_report', { p_report_id: id, p_block_target: blockTarget }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } }
              notify(blockTarget ? 'Report resolved and account blocked.' : 'Report marked reviewed.');
            }} /><AdminPartnersPanel client={supabase}/></>}
            {panel && toast && <div className={`toast ${toastPose}`} role="status" aria-live="polite"><Pip pose={toastPose}/>{toast}</div>}
          </section>
        </div>
      )}
      {confetti && <PixelConfetti/>}
      {toast && !panel && <div className={`toast ${toastPose}`} role="status" aria-live="polite"><Pip pose={toastPose}/>{toast}</div>}
      <footer>DROPQUEST · PLAY KIND · PLAY OUTSIDE · <button onClick={() => setPanel('leaderboard')}>CITY LEADERBOARD</button> · <button onClick={() => setPanel('partner')}>PARTNER WITH US</button> · <a href="/safety.html">SAFETY</a> · <a href="/report.html">REPORT</a> · <a href="/privacy.html">PRIVACY</a> · <a href="/terms.html">TERMS</a> · <a href="/contact.html">CONTACT</a> · MAP © OPENFREEMAP / © OPENSTREETMAP · GEOCODING © PHOTON</footer>
    </main>
  );
}

function Header({ user, soundOn, alertCount, onHost, onPartner, onAlerts, onToggleSound, onAccount }: { user: string; soundOn: boolean; alertCount: number; onHost: () => void; onPartner: () => void; onAlerts: () => void; onToggleSound: () => void; onAccount: () => void }) {
  return <header className="top"><div className="brand"><span className="brand-icon">✦</span><span>DROP<span className="orange">QUEST</span></span><small>SCOUT THE MAP · PLAY IRL</small></div><div className="title-plate">QUEST CONTROL</div><div className="top-actions"><button className="sound" onClick={onToggleSound}>{soundOn ? '♫ SOUND ON' : '♪ SOUND OFF'}</button><button className="partner-head-link" onClick={onPartner}>PARTNER</button><button className="sound alert-button" onClick={onAlerts} aria-label={`${alertCount} alerts`}>♧ {alertCount || ''}</button><button className="host-head-button" onClick={onHost} aria-label="Host a quest"><span className="host-head-full">+ HOST A QUEST</span><span className="host-head-compact" aria-hidden="true">+</span></button><button className="avatar" onClick={onAccount}>{user ? user.slice(0, 1).toUpperCase() : '♙'}</button></div></header>;
}

function MapPanel({ mapContainer, quests, search, placeName, hasLocation, radius, filter, demoMode, backendLoading, backendError, onRetry, onRadius, onFilter, pickLocation, onCancelPick, onSearchChange, onSearch, onLocate, onTips, onSelectPlace, onShowDemo, onHost }: {
  mapContainer: RefObject<HTMLDivElement | null>; quests: Quest[]; search: string; placeName: string; hasLocation: boolean; radius: number;
  backendLoading: boolean; backendError: string; onRetry: () => void;
  filter: 'All' | 'Open' | 'Live' | 'Sponsored'; demoMode: boolean; onRadius: (value: number) => void; onFilter: (value: 'All' | 'Open' | 'Live' | 'Sponsored') => void;
  pickLocation: boolean; onCancelPick: () => void;
  onSearchChange: (value: string) => void; onSearch: () => void; onLocate: () => void;
  onTips: () => void; onSelectPlace: (point: [number, number], label: string) => void; onShowDemo: () => void; onHost: () => void;
}) {
  const [suggestions, setSuggestions] = useState<Array<{ label: string; point: [number, number] }>>([]);
  const [suggestionError, setSuggestionError] = useState('');
  const [suggestionsMutedFor, setSuggestionsMutedFor] = useState('');
  useEffect(() => {
    const query = search.trim();
    if (query && query === suggestionsMutedFor) { setSuggestions([]); setSuggestionError(''); return; }
    if (query.length < 2) { setSuggestions([]); setSuggestionError(''); return; }
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const url = new URL('https://photon.komoot.io/api/');
        url.searchParams.set('q', query);
        url.searchParams.set('limit', '5');
        const result = await photon(url);
        if (!current) return;
        setSuggestions((result.features || []).flatMap(feature => {
          const point = feature.geometry?.coordinates;
          const label = feature.properties ? featureLabel(feature.properties) : '';
          return point && label ? [{ point, label }] : [];
        }));
        setSuggestionError('');
      } catch { if (current) { setSuggestions([]); setSuggestionError('Suggestions unavailable'); } }
    }, 450);
    return () => { current = false; window.clearTimeout(timer); };
  }, [search, suggestionsMutedFor]);

  return <div className={`map-wrap ${pickLocation ? 'is-picking' : ''}`}><div className="map" ref={mapContainer}/><div className="map-shade"/>
    <div className="map-hud">
      <div className="nearby"><b>{quests.length} QUEST{quests.length === 1 ? '' : 'S'} {hasLocation ? 'NEARBY' : 'ON MAP'}</b><small>{hasLocation ? `${radius >= 1000 ? 'Anywhere' : `Within ${radius} km`} · ${placeName}` : placeName}</small><label className="radius-label">RADIUS <select aria-label="Nearby quest radius" value={radius} onChange={event => onRadius(Number(event.target.value))}><option value="1">1 km</option><option value="5">5 km</option><option value="10">10 km</option><option value="25">25 km</option><option value="10000">Anywhere</option></select></label></div>
      <div className="search-stack"><div className="searchbar"><span aria-hidden="true">⌕</span><input aria-label="Search city or place" placeholder="Search city or place" value={search} onChange={event => onSearchChange(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); onSearch(); } }}/><button onClick={onSearch}>GO</button></div>
        {(suggestions.length > 0 || suggestionError) && <div className="suggestions" role="listbox">{suggestionError && <small>{suggestionError}</small>}{suggestions.map((suggestion, index) => <button key={`${suggestion.label}-${index}`} role="option" onClick={() => { setSuggestions([]); setSuggestionsMutedFor(suggestion.label); onSelectPlace(suggestion.point, suggestion.label); }}>{suggestion.label}</button>)}</div>}
      </div>
      <div className="map-filters" role="group" aria-label="Filter quests">{(['All', 'Open', 'Live', 'Sponsored'] as const).map(value => <button key={value} className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => onFilter(value)}>{value}</button>)}</div>
      <details className="legend"><summary>MAP KEY</summary><div className="legend-items"><span>⚑ Open</span><span>ϟ Live</span><span>★ Sponsored</span><span>× Ended / cancelled</span><span><i className="legend-dot"/> Your position</span></div></details>
      <details className="mobile-map-menu"><summary>MAP OPTIONS</summary><div className="mobile-map-options"><label className="radius-label">RADIUS <select aria-label="Nearby quest radius" value={radius} onChange={event => onRadius(Number(event.target.value))}><option value="1">1 km</option><option value="5">5 km</option><option value="10">10 km</option><option value="25">25 km</option><option value="10000">Anywhere</option></select></label><div className="mobile-key"><b>MAP KEY</b><div className="legend-items"><span>⚑ Open</span><span>ϟ Live</span><span>★ Sponsored</span><span>× Ended / cancelled</span><span><i className="legend-dot"/> Your position</span></div></div></div></details>
    </div>
    {pickLocation && <div className="pick-banner">✥ TAP THE MAP TO DROP YOUR QUEST PIN <button onClick={onCancelPick}>CANCEL</button></div>}
    <button className="locate" aria-label="Locate me" onClick={onLocate}>◎</button>
    <div className="radar"><div className="radar-sweep"/><i/><i/><i/><span>RADAR<br/>ACTIVE</span></div>
    <div className="ticker"><span>◆ FIELD NOTES</span><div className="ticker-copy">Welcome, scout! Keep quests kind and public · New quests are reviewed before appearing · Joining is always free · Pip says: adventure awaits!</div><button onClick={onTips}>PIP TIPS</button></div>
    {quests.length === 0 && <div className="map-empty"><Pip pose="point"/><div><b>{backendLoading ? 'Loading nearby quests…' : backendError ? 'Live quests are unavailable right now.' : 'No quests here yet. Host the first one!'}</b><small>{backendError || (demoMode ? 'Or load nearby demo quests to explore.' : 'Be the first scout to host here.')}</small></div>{backendError ? <button className="primary" onClick={onRetry}>TRY AGAIN</button> : !backendLoading && <><button className="primary" onClick={onHost}>HOST A QUEST</button>{demoMode && <button className="plain" onClick={onShowDemo}>SHOW DEMO QUESTS HERE</button>}</>}</div>}
  </div>;
}

function QuestBoard({ quests, isAdmin, user, now, center, selectedQuestId, onCreate, onQuest, onShare, onTips, onAdmin }: { quests: Quest[]; isAdmin: boolean; user: string; now: number; center: [number, number]; selectedQuestId?: string; onCreate: () => void; onQuest: (quest: Quest) => void; onShare: (quest: Quest) => void; onTips: () => void; onAdmin: () => void }) {
  const visible = quests.filter(quest => quest.status === 'open' || quest.status === 'live' || (quest.status === 'ended' && Boolean(quest.perks?.length && quest.endsAt && quest.endsAt > now)));
  const [sheetHeight, setSheetHeight] = useState<'closed' | 'peek' | 'open'>(() => window.matchMedia('(min-width: 901px)').matches ? 'open' : 'closed');
  const expanded = sheetHeight !== 'closed';
  return <aside className={`side quest-sheet ${sheetHeight}`}>
    <div className="quest-sheet-actions"><button className="sheet-toggle" onClick={() => setSheetHeight(value => value === 'closed' ? 'peek' : value === 'peek' ? 'open' : 'closed')} aria-expanded={expanded}><span className="sheet-grip"/><b>{expanded ? 'NEARBY QUESTS' : `⚑ ${visible.length} QUESTS NEARBY`}</b><span>{sheetHeight === 'open' ? 'COLLAPSE −' : sheetHeight === 'peek' ? 'EXPAND ↑' : 'OPEN QUEST LIST ↑'}</span></button><button className="desktop-create" onClick={onCreate}>+ HOST A QUEST</button></div>
    <button className="mobile-create" onClick={onCreate}>+ HOST</button>
    {expanded && <>
      <div className="filter"><span>{visible.length} ON MAP</span><span>{quests.filter(q => q.status === 'open').length} OPEN</span><span>{quests.filter(q => q.status === 'live').length} LIVE</span></div>
      {visible.length ? <div className="quest-list">{visible.map(quest => <article key={quest.id} className={`quest-row ${quest.id === selectedQuestId ? 'selected' : ''}`}>
        <button className="quest-open" onClick={() => onQuest(quest)}><span className={`row-icon ${quest.sponsored ? 'sponsored' : quest.status}`}>{quest.sponsored ? '★' : quest.status === 'open' ? '⚑' : quest.status === 'live' ? 'ϟ' : '×'}</span><span className="row-copy"><b>{quest.title}{quest.sponsored && <em className="partner-label">PARTNER</em>}{quest.isDemo && <em>DEMO</em>}</b><small>⌖ {quest.place} · {distanceKm(center, [quest.lng, quest.lat]).toFixed(1)} km</small><small>◷ {countdown(quest, now)} · {quest.players.length}/{quest.max} · {Math.max(0, quest.min - quest.players.length)} minimum needed</small><small className="row-status">{questStatus(quest, user, now)}</small></span><span className="row-reward">{quest.reward}<small>{quest.type.toUpperCase()}</small></span></button>
        <button className="share-mini" aria-label={`Share ${quest.title}`} title="Copy quest link" onClick={() => onShare(quest)}>↗</button>
      </article>)}</div> : <div className="board-empty"><Pip pose="point"/><b>No quests here yet. Host the first one!</b><button className="primary" onClick={onCreate}>HOST A QUEST</button></div>}
      <div className="pip-tip"><Pip/><div><b>SCOUT TIP</b><p>Every great quest starts with a curious explorer. Tap any flag to see what’s waiting.</p></div><button aria-label="Replay tutorial" onClick={onTips}>›</button></div>
      <div className="board-foot"><span>⌖ PUBLIC PLACES ONLY</span>{isAdmin && <button onClick={onAdmin}>SCOUT HQ ↗</button>}</div></>}
  </aside>;
}

function questStatus(quest: Quest, user: string, now = Date.now()) {
  if (quest.status === 'cancelled') return 'CANCELLED';
  if (quest.status === 'ended') return quest.perks?.length && quest.endsAt && quest.endsAt > now ? 'ENDED · WALK-INS OPEN' : 'ENDED';
  if (quest.status === 'live') return quest.players.length >= quest.max ? 'LIVE · FULL' : user && quest.players.includes(user) ? 'LIVE · JOINED' : 'LIVE';
  if (quest.players.length >= quest.max) return 'FULL';
  if (user && quest.players.includes(user)) return 'JOINED';
  if (quest.startsAt - now < 10 * 60_000) return 'STARTING SOON';
  return 'OPEN';
}

function Tutorial({ step, onStep, onClose }: { step: number; onStep: (next: number) => void; onClose: () => void }) {
  return <div className="tutorial"><Pip pose="point"/><div className="eyebrow">PIP’S FIELD GUIDE · {step + 1}/5</div><h2>{tutorialSteps[step]}</h2><div className="dots">{tutorialSteps.map((_, index) => <i key={index} className={index === step ? 'active' : ''}/>)}</div><div className="modal-actions"><button className="plain" onClick={onClose}>SKIP TOUR</button><button className="primary" onClick={() => step < 4 ? onStep(step + 1) : onClose()}>{step === 4 ? 'LET’S GO' : 'NEXT →'}</button></div></div>;
}

function QuestDetails({ quest, user, userId, now, onJoin, onPlay, onReport, onShare, onPoster, onFollow, onBlock, onJudge, onRewardAction }: { quest: Quest; user: string; userId: string | null; now: number; onJoin: () => void; onPlay: () => void; onReport: () => void; onShare: () => void; onPoster: () => void; onFollow: () => void; onBlock: () => void; onJudge: () => void; onRewardAction: (action: 'paid' | 'confirm' | 'dispute') => void }) {
  const isJoined = quest.players.includes(user);
  const isHost = Boolean(userId && quest.hostId === userId);
  const isMoneyReward = quest.rewardKind === 'money';
  const unpaidMoneyReward = isMoneyReward && ['winner_declared', 'host_marked_paid'].includes(quest.rewardStatus || '');
  const walkIn = Boolean(quest.perks?.length && quest.endsAt && quest.endsAt > now && ['open', 'live', 'ended'].includes(quest.status));
  const canJoin = (quest.status === 'open' && quest.startsAt > now) || walkIn;
  const canCheckIn = isJoined && (quest.status === 'live' || (quest.status === 'ended' && walkIn));
  return <><div className="eyebrow">{questStatus(quest, user)} · {quest.sponsored ? '★ PARTNER · SPONSORED · ' : ''}{quest.type.toUpperCase()}</div><h2>{quest.title}{quest.isDemo && <em className="demo-label">DEMO QUEST</em>}</h2>
    <div className="reward-banner"><span>SCOUT REWARD</span><b>{quest.reward}</b><span>FREE TO JOIN</span></div>
    <QuestPerkList perks={quest.perks || []}/>
    <div className="quest-meta"><span>◷ {countdown(quest, now)} · {quest.start}</span><span>♙ {quest.players.length} / {quest.max} slots · minimum {quest.min}</span><span>⌖ {quest.place}</span></div>
    {isMoneyReward && quest.rewardStatus && quest.rewardStatus !== 'not_applicable' && <div className={`reward-status ${quest.rewardStatus}`}><b>REWARD · {quest.rewardStatus.replace(/_/g,' ').toUpperCase()}</b><small>Joining is free. The host handles any promised reward directly.</small>{isHost && ['winner_declared','disputed'].includes(quest.rewardStatus) && <button className="plain" onClick={() => onRewardAction('paid')}>MARK PAID</button>}{quest.isWinner && quest.rewardStatus === 'host_marked_paid' && <button className="primary" onClick={() => onRewardAction('confirm')}>CONFIRM RECEIVED</button>}{quest.isWinner && unpaidMoneyReward && <button className="plain" onClick={() => onRewardAction('dispute')}>REPORT UNPAID</button>}</div>}
    {quest.winnerRule && <div className="winner-criteria"><b>WINNER RULE</b><span>{quest.winnerRule}</span></div>}
    {quest.hasWinner && <div className="winner-result"><b>WINNER · {quest.winnerName || 'Selected scout'}</b><span>{quest.winnerReason || 'Winner selected using the announced quest criteria.'}</span>{!isHost && <button className="plain" onClick={onReport}>REPORT UNFAIR RESULT</button>}</div>}
    <h3>MISSION BRIEF</h3><p>{quest.rules}</p><div className="hostline"><Pip/><span>Hosted by <b>{quest.host}</b> · ★ 4.9 scout rating</span><button onClick={onFollow}>FOLLOW</button><button onClick={onBlock}>BLOCK</button><button onClick={onReport}>⚑ REPORT</button></div>
    {canCheckIn ? <button className="primary full" onClick={onPlay}>{quest.hasWinner ? 'CHECK IN FOR YOUR PERK →' : 'CHECK IN & PLAY →'}</button> : <button className="primary full" disabled={!canJoin || quest.players.length >= quest.max} onClick={onJoin}>{quest.status === 'cancelled' ? 'QUEST CANCELLED' : walkIn ? 'JOIN WALK-IN QUEST · FREE →' : 'JOIN QUEST · FREE →'}</button>}
    {isHost && quest.creative && quest.status === 'ended' && !quest.hasWinner && quest.endsAt !== undefined && now <= quest.endsAt + 24 * 60 * 60_000 && <button className="primary full" onClick={onJudge}>REVIEW ENTRIES & PICK WINNER</button>}
    <button className="plain full" onClick={onShare}>↗ SHARE QUEST</button><button className="plain full" onClick={onPoster}>PRINT QUEST POSTER · QR</button>
    <small className="fine">Minimum {quest.min} scouts needed to launch · Public place rules apply.</small>
  </>;
}

function LoginPanel({ backendEnabled, onLogin }: { backendEnabled: boolean; onLogin: (name: string, email: string, birthDate: string) => void }) {
  return <><div className="eyebrow">SCOUT ID</div><h2>Welcome, explorer</h2><p>Save your quests and team up with nearby scouts.</p><form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); onLogin(String(form.get('name') || 'Scout'), String(form.get('email') || ''), String(form.get('birth_date') || '')); }}><label>Your scout name</label><input required name="name" maxLength={40} placeholder="e.g. FoxScout"/><label>Email</label><input required type="email" name="email" placeholder="you@example.com"/>{backendEnabled ? <><label>Date of birth (18+)</label><input required type="date" name="birth_date" max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0,10)}/></> : <label className="age-check"><input type="checkbox" name="adult" required/> I confirm that I am 18 or older.</label>}<button className="primary full">CONTINUE WITH EMAIL →</button></form><small className="fine">{backendEnabled ? 'We send a one-time sign-in link. Your date of birth is checked by the server and is never public.' : 'Demo sign-in stays on this device. Live email sign-in is available when Supabase is configured.'}</small></>;
}

function CreatePanel({ draft, step, onStep, onDraft, businesses, perkValues, onPerkDraft, onPickLocation, onSubmit }: { draft: QuestDraft; step: number; onStep: (step: number) => void; onDraft: (value: Partial<QuestDraft>) => void; businesses: PartnerBusiness[]; perkValues: PartnerPerkDraft; onPerkDraft: (value: Partial<PartnerPerkDraft>) => void; onPickLocation: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [error, setError] = useState('');
  const minStart = new Date(Date.now() + 60_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  function nextStep() {
    setError('');
    if (step === 0 && !draft.title.trim()) { setError('Add a quest name to continue.'); return; }
    if (step === 0 && draft.rewardKind === 'voucher' && (draft.reward.trim().length < 3 || draft.reward.trim().length > 60)) { setError('Describe the sponsor voucher in 3 to 60 characters.'); return; }
    if (step === 1) {
      const startsAt = new Date(draft.start).getTime();
      const endsAt = new Date(draft.end).getTime();
      if (!Number.isFinite(startsAt) || startsAt <= Date.now()) { setError('Choose a start time in the future.'); return; }
      if (!Number.isFinite(endsAt) || endsAt <= startsAt) { setError('Choose an end time after the start time.'); return; }
      if (!draft.place.trim() || !draft.rules.trim()) { setError('Add a public place and mission rules.'); return; }
      if (Number(draft.min) > Number(draft.max)) { setError('Minimum scouts must not exceed maximum scouts.'); return; }
      if (draft.type.toLowerCase().includes('treasure') && draft.huntCode.trim().length < 4) { setError('Add a clue code with at least four characters.'); return; }
      if (!draft.type.toLowerCase().includes('treasure') && draft.winnerRule.trim().length < 8) { setError('Add the judging criteria scouts will see before joining.'); return; }
    }
    onStep(Math.min(2, step + 1));
  }
  const startText = draft.start ? new Date(draft.start).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Choose a time';
  const endText = draft.end ? new Date(draft.end).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Choose an end time';
  const rewardLabel = draft.rewardKind === 'none' ? 'No reward' : draft.rewardKind === 'badge' ? 'Scout badge' : draft.reward.trim();
  return <><div className="eyebrow">NEW MISSION · {step + 1}/3</div><h2>Drop a quest</h2><div className="wizard-progress" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map(index => <span key={index} className={index <= step ? 'complete' : ''}/>)}</div><p>Keep it safe, public and welcoming. Joining is always free.</p><form noValidate onSubmit={onSubmit}>
    {step === 0 && <div className="wizard-step"><label>Quest name</label><input name="title" placeholder="The Midnight Garden Hunt" value={draft.title} onChange={event => onDraft({ title: event.target.value })}/><label>Quest type</label><select name="type" value={draft.type} onChange={event => onDraft({ type: event.target.value })}><option>Treasure hunt</option><option>Photo quest</option><option>Creative challenge</option></select><label>Reward type</label><select name="rewardKind" value={draft.rewardKind} onChange={event => onDraft({ rewardKind: event.target.value as QuestDraft['rewardKind'], reward: '' })}><option value="none">No reward</option><option value="badge">Scout badge</option><option value="voucher">Sponsor voucher</option></select>{draft.rewardKind === 'voucher' && <><label>Sponsor voucher description · 3–60 characters</label><input name="reward" minLength={3} maxLength={60} placeholder="Coffee voucher at Maple Cafe" value={draft.reward} onChange={event => onDraft({ reward: event.target.value })}/><small className="fine">Money rewards are currently disabled.</small></>}</div>}
    {step === 1 && <div className="wizard-step"><label>Start time</label><input name="start" type="datetime-local" min={minStart} value={draft.start} onChange={event => { const start = event.target.value; const endDate = new Date(new Date(start).getTime() + 2 * 60 * 60_000); const end = `${endDate.getFullYear()}-${String(endDate.getMonth()+1).padStart(2,'0')}-${String(endDate.getDate()).padStart(2,'0')}T${String(endDate.getHours()).padStart(2,'0')}:${String(endDate.getMinutes()).padStart(2,'0')}`; onDraft({ start, end: draft.end || end }); }}/><label>End time · required</label><input name="end" type="datetime-local" min={draft.start || minStart} value={draft.end} onChange={event => onDraft({ end: event.target.value })}/><label>Public place</label><div className="place-picker"><input name="place" placeholder="Park, plaza or public venue" value={draft.place} onChange={event => onDraft({ place: event.target.value })}/><button className="plain" type="button" onClick={onPickLocation}>PICK ON MAP</button></div>{draft.type.toLowerCase().includes('treasure') && <><label>Private clue code · minimum 4 characters</label><input name="huntCode" required minLength={4} maxLength={60} autoComplete="new-password" value={draft.huntCode} onChange={event => onDraft({ huntCode: event.target.value })}/><small className="fine">Live codes are hashed on the server. Only demo codes stay on this device.</small></>}{!draft.type.toLowerCase().includes('treasure') && <><label>Judging criteria · shown before scouts join</label><textarea name="winnerRule" required minLength={8} maxLength={1000} rows={3} placeholder="For example: choose the clearest photo that follows the mission rules." value={draft.winnerRule} onChange={event => onDraft({ winnerRule: event.target.value })}/><small className="fine">The host has 24 hours after the quest ends to choose a checked-in participant's submission. Then Scout HQ decides.</small></>}<div className="two"><div><label>Minimum scouts</label><input name="min" type="number" min="2" value={draft.min} onChange={event => onDraft({ min: event.target.value })}/></div><div><label>Maximum scouts</label><input name="max" type="number" min="2" value={draft.max} onChange={event => onDraft({ max: event.target.value })}/></div></div><label>Mission rules</label><textarea name="rules" rows={3} placeholder="What should scouts do? Keep people and places safe." value={draft.rules} onChange={event => onDraft({ rules: event.target.value })}/></div>}
    {step === 1 && <PartnerPerkFields businesses={businesses} values={perkValues} onChange={onPerkDraft}/>}
    {step === 2 && <div className="quest-preview"><div className="eyebrow">FINAL PREVIEW</div><h3>{draft.title}</h3><span>{draft.type} · starts {startText}</span><span>Ends {endText}</span><span>⌖ {draft.place}</span><span>♙ {draft.min}–{draft.max} scouts</span><b>{rewardLabel} · FREE TO JOIN</b>{perkValues.businessId && <p><b>Partner perks:</b> {perkValues.checkinTitle && `Check-in: ${perkValues.checkinTitle}. `}{perkValues.winnerTitle && `Winner: ${perkValues.winnerTitle}.`}</p>}{draft.winnerRule && <p><b>Judging criteria:</b> {draft.winnerRule}</p>}<p>{draft.rules}</p><small>Quest will go to Scout HQ for approval before it appears on the map.</small></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="wizard-actions">{step > 0 && <button className="plain" type="button" onClick={() => { setError(''); onStep(step - 1); }}>← BACK</button>}<button className="primary" type="button" onClick={event => step < 2 ? nextStep() : event.currentTarget.closest('form')?.requestSubmit()}>{step < 2 ? 'CONTINUE →' : 'SUBMIT FOR APPROVAL →'}</button></div>
  </form></>;
}

function CheckInPanel({ quest, onVerified, onBack, notify }: { quest: Quest; onVerified: (point: [number, number]) => void; onBack: () => void; notify: (message: string) => void }) {
  return <><div className="eyebrow">FIELD CHECK-IN · {quest.type.toUpperCase()}</div><h2>At the quest spot?</h2><p>Check in within 100 metres of this public location. The server validates the coordinates.</p><button className="primary full" onClick={() => requestCurrentPosition(point => {
    if (!supabase) {
      const distance = Math.hypot((point[1] - quest.lat) * 111, (point[0] - quest.lng) * 85);
      if (distance >= .1) { notify('Move closer to the quest spot first.'); return; }
    }
    onVerified(point);
  }, () => notify('Location unavailable. Allow location access and use HTTPS, or search for the quest place.'))}>◎ VERIFY MY LOCATION</button><button className="plain full" onClick={onBack}>BACK TO QUEST</button></>;
}

function CodePanel({ challengeId, expectedCode, onWrong, onComplete }: { challengeId: string; expectedCode?: string; onWrong: () => void; onComplete: (winner?: { name?: string; reason?: string }) => void }) {
  const [error, setError] = useState('');
  return <><div className="eyebrow">TREASURE HUNT · SERVER VALIDATED</div><h2>Enter the found code</h2><p>Find the clue at the public quest spot and enter its code here.</p><form onSubmit={event => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') || '').trim();
    if (!supabase) { if (code.toUpperCase() === expectedCode?.toUpperCase()) onComplete(); else { setError('That clue code does not match. Check the clue and try again.'); onWrong(); } return; }
    void supabase.rpc('submit_hunt_code', { p_challenge_id: challengeId, p_code: code }).then(({ data, error: requestError }) => {
      if (requestError) setError(friendlyServerError(requestError.message));
      else if (data?.winner === true) onComplete({ name: data.winner_name, reason: data.winner_reason });
      else { setError('That clue code was not accepted.'); onWrong(); }
    });
  }}><input name="code" required autoComplete="off" placeholder="Enter clue code"/><button className="primary full">SUBMIT CLUE →</button></form>{error && <p className="form-error" role="alert">{error}</p>}<small className="fine">{supabase ? 'Live hunt codes are checked on the server and are never included in map data.' : expectedCode ? `Demo clue: ${expectedCode}` : 'This demo quest has no clue code.'}</small></>;
}

function UploadPanel({ name, onChange, onComplete }: { name: string; onChange: (name: string, file: File | null) => void; onComplete: (file: File) => void }) {
  const [file, setFile] = useState<File | null>(null);
  return <><div className="eyebrow">CREATIVE QUEST SUBMISSION</div><h2>Show your creation</h2><p>Upload a photo or short video. Please avoid filming people without consent.</p><label className="upload">▧<span>{name || 'Choose a photo or video'}</span><input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={event => { const selected = event.target.files?.[0] || null; setFile(selected); onChange(selected?.name || '', selected); }}/></label><button className="primary full" onClick={() => file && onComplete(file)} disabled={!file}>SEND SUBMISSION →</button></>;
}

function PixelConfetti() {
  return <div className="confetti" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} style={{ left: `${(index * 37) % 100}%`, animationDelay: `${(index % 7) * 70}ms`, animationDuration: `${1200 + (index % 4) * 120}ms` }}/>)}</div>;
}

function ResultPanel({ quest, onRate, onShare, onReplay }: { quest: Quest; onRate: (score: number) => void; onShare: () => void; onReplay: () => void }) {
  const [rating, setRating] = useState(0);
  return <><div className="eyebrow">QUEST COMPLETE · RESULTS</div><h2>Nice work, scout!</h2><div className="share-card"><Pip pose="happy"/><div><b>{quest.title}</b><span>Verified quest complete · {quest.place}</span><strong>{quest.reward}</strong></div><small>DROPQUEST · PLAY KIND · PLAY OUTSIDE</small></div><p>Rate your host so other scouts know what to expect.</p><div className="rating">{[1, 2, 3, 4, 5].map(star => <button key={star} aria-label={`${star} stars`} aria-pressed={rating===star} onClick={() => setRating(star)}>★</button>)}</div><button className="primary full" onClick={() => rating ? onRate(rating) : undefined} disabled={!rating}>RATE CHALLENGER →</button><button className="plain full" onClick={onShare}>↗ SHARE QUEST CARD</button><button className="plain full" onClick={onReplay}>PLAY AGAIN · NO STREAKS</button></>;
}

function ReportPanel({ quest, onCancel, onSubmit }: { quest: Quest; onCancel: () => void; onSubmit: (reason: string) => void }) {
  return <><div className="eyebrow">COMMUNITY SAFETY</div><h2>Report this quest</h2><p>Tell Scout HQ what feels unsafe or misleading. Reports stay private.</p><form onSubmit={event => { event.preventDefault(); onSubmit(String(new FormData(event.currentTarget).get('reason') || '').trim()); }}><label>What happened?</label><textarea name="reason" required minLength={8} maxLength={1000} rows={5} placeholder="Describe the concern and where it happened."/><div className="wizard-actions"><button className="plain" type="button" onClick={onCancel}>CANCEL</button><button className="primary">SEND REPORT</button></div></form><small className="fine">Quest: {quest.title}. For immediate danger, contact local emergency services.</small></>;
}

function JudgePanel({ quest, isAdmin, onPick }: { quest: Quest; isAdmin: boolean; onPick: (userId: string, reason: string) => void }) {
  const [entries, setEntries] = useState<Array<{ user_id: string; display_name: string; url: string; mime: string }>>([]);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => {
    let active = true;
    if (!supabase) { setError('Creative winner selection needs a connected Supabase project.'); return; }
    void supabase.rpc('get_quest_submissions', { p_challenge_id: quest.id }).then(async ({ data, error: requestError }) => {
      if (requestError) { if (active) setError(friendlyServerError(requestError.message)); return; }
      const resolved = await Promise.all((data || []).map(async (row: { user_id: string; display_name: string; object_path: string }) => {
        const { data: signed } = await supabase!.storage.from('quest-submissions').createSignedUrl(row.object_path, 60);
        return { user_id: row.user_id, display_name: row.display_name, url: signed?.signedUrl || '', mime: row.object_path.toLowerCase().match(/\.(mp4|mov)$/)?.[1] ? 'video' : 'image' };
      }));
      if (active) setEntries(resolved);
    });
    return () => { active = false; };
  }, [quest.id]);
  return <><div className="eyebrow">{isAdmin ? 'SCOUT HQ · OVERDUE JUDGING' : 'HOST REVIEW · CREATIVE QUEST'}</div><h2>Choose the winning entry</h2><p><b>Announced criteria:</b> {quest.winnerRule || 'Use the criteria in the mission brief.'}</p>{error && <p className="form-error">{error}</p>}{entries.length > 0 && <><label className="judge-reason-label">Short reason shown with the winner</label><textarea value={reason} onChange={event => setReason(event.target.value)} minLength={8} maxLength={300} rows={3} placeholder="Explain how the winning entry met the announced criteria."/><small className="fine">8–300 characters. The winner must be a checked-in participant with a submission. Hosts cannot win their own quest.</small></>}{entries.map((entry, index) => <article className="submission-card" key={`${entry.user_id}-${index}`}>{entry.url && (entry.mime === 'video' ? <video src={entry.url} controls preload="metadata"/> : <img src={entry.url} alt={`Entry by ${entry.display_name}`}/>)}<b>{entry.display_name}</b><button className="primary full" disabled={reason.trim().length < 8} onClick={() => onPick(entry.user_id, reason.trim())}>SELECT THIS WINNER</button></article>)}{!entries.length && !error && <p>No entries yet.</p>}</>;
}

function LeaderboardPanel({ city }: { city: string }) {
  const [rows, setRows] = useState<Array<{ display_name: string; xp: number; verified_quests: number }>>([]);
  const [counts, setCounts] = useState<{ joins: number; completions: number; returning_players: number } | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    if (!supabase) { setRows([{ display_name: 'Demo Pip', xp: 120, verified_quests: 4 }, { display_name: 'Mira', xp: 80, verified_quests: 3 }, { display_name: 'Dev', xp: 45, verified_quests: 2 }]); setLoading(false); return; }
    const cityParts = city.split(',');
    const cityKey = cityParts[cityParts.length - 1]?.trim() || city;
    void Promise.all([supabase.rpc('weekly_city_leaderboard', { p_city_key: cityKey }), supabase.rpc('city_activity_counts', { p_city_key: cityKey })]).then(([board,activity]) => {
      if (active) {
        setRows(board.error ? [] : (board.data || []) as typeof rows);
        const data = activity.data as { suppressed?: boolean; joins?: number; completions?: number; returning_players?: number } | null;
        setCounts(data && !data.suppressed ? { joins: data.joins || 0, completions: data.completions || 0, returning_players: data.returning_players || 0 } : null);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [city]);
  return <><div className="eyebrow">WEEKLY CITY BOARD</div><h2>Scouts in {city}</h2><p>Earn XP from server-verified quest participation. No streaks or penalties.</p>{loading ? <p>Loading scout scores…</p> : rows.length ? <ol className="leaderboard">{rows.map((row,index) => <li key={`${row.display_name}-${index}`}><span>{index+1}. {row.display_name}</span><b>{row.xp} XP</b><small>{row.verified_quests} verified quests</small></li>)}</ol> : <p>No verified scores here this week yet. Be the first to play.</p>}{counts && <p className="fine">City activity: {counts.joins} joins · {counts.completions} verified completions · {counts.returning_players} returning players. Small groups are suppressed for privacy.</p>}</>;
}

function AlertsPanel({ alerts, quests, onOpen }: { alerts: Array<{ id: string; challenge_id: string | null; kind: string; created_at: string }>; quests: Quest[]; onOpen: (alert: { id: string; challenge_id: string | null; kind: string; created_at: string }) => void }) {
  return <><div className="eyebrow">SCOUT MAIL · IN APP</div><h2>Nearby quest alerts</h2><p>Only approved quests within the area you shared, plus hosts you follow.</p>{alerts.length ? alerts.map(alert => <button className="alert-row" key={alert.id} onClick={() => onOpen(alert)}><b>{alert.kind === 'quest_won' ? 'A winner was declared' : alert.kind === 'quest_cancelled' ? 'Quest cancelled' : alert.kind === 'quest_live' ? 'Quest is live' : alert.kind === 'nearby_quest' ? 'A new quest is nearby' : 'A host you follow posted a quest'}</b><span>{quests.find(quest => quest.id === alert.challenge_id)?.title || 'Tap to view quest'}</span><small>{new Date(alert.created_at).toLocaleString()}</small></button>) : <p>No new alerts. You can check the map whenever it suits you.</p>}</>;
}

function ProfilePanel({ user, quests, userId, hasShop, onMyShop, onMyQuests, onCoupons, nearbyAlertsOn, onToggleNearbyAlerts, onSignOut }: { user: string; quests: Quest[]; userId: string | null; hasShop: boolean; onMyShop: () => void; onMyQuests: () => void; onCoupons: () => void; nearbyAlertsOn: boolean; onToggleNearbyAlerts: () => void; onSignOut: () => void }) {
  const joined = quests.filter(quest => quest.players.includes(user));
  const [xp, setXp] = useState(0);
  const [badges, setBadges] = useState<string[]>([]);
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    void Promise.all([
      supabase.from('xp_ledger').select('points').eq('user_id', userId),
      supabase.from('passport_badges').select('city_key,badge').eq('user_id', userId),
    ]).then(([xpResult,badgeResult]) => {
      if (active) {
        setXp((xpResult.data || []).reduce((total, row) => total + Number(row.points || 0), 0));
        setBadges((badgeResult.data || []).map(row => `${String(row.city_key).replace(/-/g,' ')} · ${row.badge}`));
      }
    });
    return () => { active = false; };
  }, [userId]);
  return <><div className="eyebrow">SCOUT PROFILE</div><h2>{user}, ready?</h2><div className="stats"><b>{joined.length}<small>JOINED</small></b><b>{quests.filter(quest => quest.host === user).length}<small>CREATED</small></b><b>{quests.filter(quest => quest.isWinner).length}<small>WON</small></b></div>{userId && <section className="profile-xp"><b>{xp} XP · LEVEL {Math.floor(xp / 100) + 1}</b><small>XP is awarded for server-verified participation. No streak penalties.</small><b>City passport</b>{badges.length ? badges.map(badge => <span key={badge}>✦ {badge}</span>) : <small>Complete verified quests to earn city badges.</small>}</section>}<button className="plain full" onClick={onMyQuests}>MY QUESTS</button>{hasShop && <button className="plain full" onClick={onMyShop}>MY SHOP</button>}<button className="plain full" onClick={onCoupons}>MY COUPONS</button><button className="plain full" onClick={onToggleNearbyAlerts}>{nearbyAlertsOn ? 'TURN OFF NEARBY QUEST ALERTS' : 'TURN ON NEARBY QUEST ALERTS'}</button><h3>YOUR QUEST LOG</h3>{joined.map(quest => <p key={quest.id}>⚑ {quest.title} · {quest.status}</p>)}<button className="primary full" onClick={onSignOut}>SIGN OUT</button></>;
}

function AdminPanel({ quests, onApprove, onReject, onModerateReport, onReviewWinner }: { quests: Quest[]; onApprove: (id: string) => void; onReject: (id: string) => void; onModerateReport: (id: string, blockTarget: boolean) => void; onReviewWinner: (id: string) => void }) {
  const pending = quests.filter(quest => quest.status === 'pending');
  const [pendingPerks, setPendingPerks] = useState<QuestPerk[]>([]);
  const [reports, setReports] = useState<Array<{ id: string; reporter_name: string; challenge_title: string | null; target_name: string | null; reason: string }>>([]);
  const [winnerCases, setWinnerCases] = useState<Array<{ id: string; title: string; place_label: string; ends_at: string; winner_rule: string; submission_count: number }>>([]);
  const [reportError, setReportError] = useState('');
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void Promise.all([supabase.rpc('pending_reports'), supabase.rpc('admin_winner_decisions')]).then(([reportResult,winnerResult]) => { if (active) { setReports((reportResult.data || []) as typeof reports); setWinnerCases((winnerResult.data || []) as typeof winnerCases); const errorMessage = reportResult.error?.message || winnerResult.error?.message; setReportError(errorMessage ? friendlyServerError(errorMessage) : ''); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    if (!supabase || !pending.length) { setPendingPerks([]); return; }
    void supabase.rpc('get_quest_perks', { p_challenge_ids: pending.map(quest => quest.id) }).then(({ data, error }) => { if (active) setPendingPerks(error ? [] : (data || []) as QuestPerk[]); });
    return () => { active = false; };
  }, [pending.map(quest => quest.id).join('|')]);
  return <><div className="eyebrow">SCOUT HQ · MODERATION</div><h2>Quest approvals</h2><p>Review submissions before they appear on the map.</p>{pending.map(quest => <div className="approval" key={quest.id}><b>{quest.title}</b><small>{quest.place} · {quest.type}</small><p>{quest.rules}</p><QuestPerkList perks={pendingPerks.filter(perk => perk.challenge_id === quest.id)}/><button className="primary" onClick={() => onApprove(quest.id)}>APPROVE</button><button className="plain" onClick={() => onReject(quest.id)}>REJECT</button></div>)}{pending.length === 0 && <div className="empty"><Pip/><p>All clear, scout. New quests wait here for review.</p></div>}<h3>Overdue winner decisions</h3>{winnerCases.length ? winnerCases.map(item => <div className="approval" key={item.id}><b>{item.title}</b><small>{item.place_label} · ended {new Date(item.ends_at).toLocaleString()}</small><p>Host criteria: {item.winner_rule} · {item.submission_count} eligible submissions</p><button className="primary" onClick={() => onReviewWinner(item.id)}>REVIEW & PICK WINNER</button></div>) : <p>No overdue winner decisions.</p>}<h3>Community reports</h3>{reportError && <p className="form-error">{reportError}</p>}{reports.length ? reports.map(report => <div className="approval" key={report.id}><b>{report.challenge_title || 'Account report'}</b><small>From {report.reporter_name} · Target {report.target_name || 'quest'}</small><p>{report.reason}</p><button className="plain" onClick={() => onModerateReport(report.id,false)}>MARK REVIEWED</button>{report.target_name && <button className="primary" onClick={() => onModerateReport(report.id,true)}>BLOCK TARGET & CLOSE</button>}</div>) : !reportError && <p>No reports need review.</p>}</>;
}

createRoot(document.getElementById('root')!).render(<App/>);
