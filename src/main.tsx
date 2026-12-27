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
type Panel = '' | 'quest' | 'login' | 'create' | 'play' | 'code' | 'upload' | 'admin' | 'result' | 'report' | 'judge' | 'partner' | 'shop' | 'coupons';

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
  const [quests, setQuests] = useState<Quest[]>([]);
  const questsRef = useRef(quests);
  questsRef.current = quests;
  const [selectedQuest, setSelectedQuest] = useState<Quest | null>(null);
  const [questFilter, setQuestFilter] = useState<'All' | 'Open' | 'Live' | 'Sponsored'>('All');
  const [panel, setPanel] = useState<Panel>('');
  const [shopTab, setShopTab] = useState<'new' | 'redeem' | 'results'>('new');
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [user, setUser] = useState('');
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
  const [draft, setDraft] = useState<QuestDraft>({ title: '', type: 'Treasure hunt', reward: '', rewardKind: 'none', huntCode: '', start: '', end: '', place: '', min: '2', max: '500', rules: '', winnerRule: '' });
  const [partnerBusinesses, setPartnerBusinesses] = useState<PartnerBusiness[]>([]);
  const [partnerPerkDraft, setPartnerPerkDraft] = useState<PartnerPerkDraft>({ businessId: '', checkinTitle: '', checkinTerms: '', checkinClaims: '100', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
  const [partnerAdminOpen, setPartnerAdminOpen] = useState(false);
  const [createStep, setCreateStep] = useState(0);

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

        if (active) setNearbyAlertsOn(false);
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

  useEffect(() => {  }, [quests]);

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
    try { await navigator.clipboard.writeText(link.toString()); notify('Quest link copied.'); }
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
    if (!user) { setSelectedQuest(quest); setPanel('login'); notify('Sign in to play this quest'); return; }
    if (supabase) {
      const { error } = await supabase.rpc('join_challenge', { p_challenge_id: quest.id });
      if (error && !error.message.toLowerCase().includes('you already joined this quest')) { notify(friendlyServerError(error.message), 'sad'); return; }
      await refreshLiveQuests();
      setSelectedQuest({ ...quest, players: quest.players.includes(user) ? quest.players : [...quest.players, user] });
      setPanel('play');
      notify(error ? 'You already joined this quest. Check in when it starts.' : 'Quest joined! Pip is cheering you on.');
      return;
    }
    notify('Live quests require a connection to Supabase.', 'sad');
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
      { tier: 'winner', title: partnerPerkDraft.winnerTitle, terms: partnerPerkDraft.winnerTerms, claims: '1', days: partnerPerkDraft.winnerDays },
    ].filter(perk => perk.tier === 'winner' || perk.title.trim());
    if (!partnerPerkDraft.winnerTitle.trim()) { notify('Add the required winner coupon.'); return; }
    if (requestedPerks.length && !partnerPerkDraft.businessId && !partnerBusinesses.some(shop => shop.status === 'active')) { notify('Choose the partner shop for these perks.'); return; }
    if (requestedPerks.some(perk => perk.title.trim().length < 3 || perk.title.trim().length > 80 || perk.terms.length > 500 || Number(perk.claims) < 1 || Number(perk.claims) > 1000 || Number(perk.days) < 1 || Number(perk.days) > 90)) { notify('Check perk title, terms, coupon limit and validity days.'); return; }
    if (supabase) {
      const point = draftPoint || center;
      const rewardKind = 'none';
      const rewardLabel = 'No reward';
      const businessId = partnerPerkDraft.businessId || partnerBusinesses.find(shop => shop.status === 'active')?.id || '';
      if (!businessId) { notify('No active partner shop is linked to your account.', 'sad'); return; }
      const { data: challengeId, error } = await supabase.rpc('create_challenge', {
        p_title: draft.title.trim(), p_kind: type.toLowerCase().includes('treasure') ? 'treasure' : type.toLowerCase().includes('photo') ? 'photo' : 'creative',
        p_reward_label: rewardLabel, p_reward_kind: rewardKind, p_place_label: draft.place.trim(),
        p_reward_amount: null, p_currency: null, p_country_code: null,
        p_lat: point[1], p_lng: point[0], p_starts_at: new Date(startsAt).toISOString(),
        p_min_players: 2, p_max_players: 500, p_rules: draft.rules.trim(), p_winner_rule: type.toLowerCase().includes('treasure') ? 'First player with the correct code wins.' : draft.winnerRule.trim(), p_ends_at: new Date(endsAt).toISOString(), p_hunt_code: draft.huntCode.trim() || null,
      });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      let perkFailure = false;
      for (const perk of requestedPerks) {
        const result = await supabase.rpc('set_quest_perk', { p_challenge_id: String(challengeId), p_business_id: businessId, p_tier: perk.tier, p_title: perk.title.trim(), p_terms: perk.terms.trim(), p_max_claims: Number(perk.claims), p_valid_days: Number(perk.days) });
        if (result.error) { perkFailure = true; notify(`Quest submitted, but a perk could not be saved: ${friendlyPerkError(result.error.message)} Open My Quests to retry while it is pending.`, 'sad'); }
      }
      setDraftPoint(null);
      setDraft({ title: '', type: 'Treasure hunt', reward: '', rewardKind: 'none', huntCode: '', start: '', end: '', place: '', min: '2', max: '500', rules: '', winnerRule: '' });
      setPartnerPerkDraft({ businessId: '', checkinTitle: '', checkinTerms: '', checkinClaims: '500', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
      await refreshPendingQuests();
      setShopTab('results'); setPanel('shop');
      if (!perkFailure) notify('Quest submitted · Waiting for approval.');
      return;
    }
    notify('Connect the partner app to Supabase before submitting quests.', 'sad');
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
    if (!user) { setPanel('partner'); notify('Sign in to request partner access.'); return; }
    if (!partnerBusinesses.some(shop => shop.status === 'active')) { setPanel('partner'); return; }
    setDraftPoint(null);
    setCreateStep(0);
    setPanel('create');
  }

  function closeTutorial() {
    setTutorialOpen(false);
    localStorage.setItem('dq-tutorial', '1');
  }

  const demoQuestsHere = quests;
  const nearbyQuests = demoQuestsHere.filter(quest => isValidQuest(quest) && quest.status !== 'pending' && (!hasLocation || radius >= 10_000 || distanceKm(center, [quest.lng, quest.lat]) <= radius));
  const filteredQuests = nearbyQuests.filter(quest => quest.status === 'open' || quest.status === 'live');
  const isAdmin = supabase ? backendIsAdmin : user.toLowerCase() === 'admin';

  return (
    <main className="shell">
      <Header user={user} hasShop={partnerBusinesses.length > 0} onPartner={() => setPanel(partnerBusinesses.length > 0 ? 'shop' : 'partner')} onAccount={() => setPanel(user ? 'coupons' : 'login')} />
      <section className="game">
        <MapPanel
          mapContainer={mapContainer} quests={filteredQuests} search={search} onSearchChange={setSearch} backendLoading={backendLoading} backendError={backendError} onRetry={() => void refreshLiveQuests()}
          placeName={placeName} pickLocation={pickLocation} onCancelPick={() => setPickLocation(false)}
          onSelectPlace={(point, label) => { setCenter(point); setPlaceName(label); setHasLocation(true); setSearch(label); mapRef.current?.flyTo({ center: point, zoom: 12 }); }}
          onSearch={searchCity} onLocate={locateMe}
        />
        <QuestBoard quests={filteredQuests} isAdmin={isAdmin} user={user} now={clockNow} center={center} selectedQuestId={selectedQuest?.id} onCreate={requestCreate} onQuest={quest => { setSelectedQuest(quest); setPanel('quest'); }} onTips={() => notify('Pip: Open a quest to see the shop, task and coupon.')} onAdmin={() => setPanel('admin')} />
      </section>
      {panel && (
        <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) setPanel(''); }}>
          <section className={`modal ${panel === 'quest' ? 'quest-modal' : ''}`}>
            <button className="close" onClick={() => setPanel('')} aria-label="Close">×</button>
            {panel === 'quest' && selectedQuest && <QuestDetails quest={selectedQuest} user={user} userId={userId} now={clockNow} onJoin={() => joinQuest(selectedQuest)} onPlay={() => setPanel('play')} onReport={() => setPanel('report')} onJudge={() => setPanel('judge')} />}
            {panel === 'login' && <LoginPanel backendEnabled={Boolean(supabase)} onLogin={async (name, email, birthDate) => {
              if (supabase) {
                const { error } = await supabase.auth.signInWithOtp({ email, options: { data: { display_name: name, birth_date: birthDate }, emailRedirectTo: selectedQuest ? `${window.location.origin}/?quest=${encodeURIComponent(selectedQuest.id)}` : window.location.origin } });
                if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
                setPanel(''); notify('Check your email for a secure sign-in link.');
              } else {
                notify('Sign-in is unavailable until this app is connected to Supabase.', 'sad');
              }
            }} />}
            {panel === 'create' && <CreatePanel draft={draft} onDraft={value => setDraft(current => ({ ...current, ...value }))} businesses={partnerBusinesses} perkValues={partnerPerkDraft} onPerkDraft={value => setPartnerPerkDraft(current => ({ ...current, ...value }))} onPickLocation={() => { setPanel(''); setPickLocation(true); }} onSubmit={createQuest} />}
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
              setPanel('coupons'); setConfetti(true); notify('Pip: “You found it! Quest won. Your coupon is in My Coupons.”'); window.setTimeout(() => setConfetti(false), 2600);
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
              setPanel('coupons'); notify('Pip: “Your entry is sent to the host for judging. Check My Coupons for any check-in perk.”', 'point');
            }} />}
            {panel === 'result' && <MyCouponsPanel client={supabase}/>}
            {panel === 'report' && selectedQuest && <ReportPanel quest={selectedQuest} onCancel={() => setPanel('quest')} onSubmit={submitReport} />}
            {panel === 'judge' && selectedQuest && <JudgePanel quest={selectedQuest} isAdmin={isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000} onPick={(winnerId, reason) => selectCreativeWinner(winnerId, reason, isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000)} />}
            {panel === 'partner' && <PartnerRequestPanel client={supabase} signedIn={Boolean(userId || (!supabase && user))} onSignIn={() => setPanel('login')}/>}
            {panel === 'shop' && <MyShopHub tab={shopTab} onTab={setShopTab} client={supabase} draft={draft} onDraft={value => setDraft(current => ({...current,...value}))} perkValues={partnerPerkDraft} onPerkDraft={value => setPartnerPerkDraft(current => ({...current,...value}))} onPickLocation={() => {setPanel('');setPickLocation(true);}} onCreate={createQuest} businesses={partnerBusinesses} onReview={id => {const item=quests.find(q=>q.id===id);if(item){setSelectedQuest(item);setPanel('judge');}}} />}
            {panel === 'coupons' && <MyCouponsPanel client={supabase}/>}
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
      <footer>DROPQUEST · PLAY FREE · MAP © OPENFREEMAP / © OPENSTREETMAP · GEOCODING © PHOTON · <button onClick={() => setPanel('partner')}>FOR BUSINESSES</button> · <a href="/report.html">REPORT</a></footer>
    </main>
  );
}

function MyShopHub({ tab, onTab, client, draft, onDraft, perkValues, onPerkDraft, onPickLocation, onCreate, businesses, onReview }: { tab: 'new' | 'redeem' | 'results'; onTab: (tab: 'new' | 'redeem' | 'results') => void; client: typeof supabase; draft: QuestDraft; onDraft: (value: Partial<QuestDraft>) => void; perkValues: PartnerPerkDraft; onPerkDraft: (value: Partial<PartnerPerkDraft>) => void; onPickLocation: () => void; onCreate: (event: FormEvent<HTMLFormElement>) => void; businesses: PartnerBusiness[]; onReview: (id: string) => void }) {
  return <><div className="eyebrow">PARTNER WORKSPACE</div><h2>My Shop</h2><nav className="shop-tabs" aria-label="My Shop"><button className={tab==='new'?'active':''} onClick={()=>onTab('new')}>NEW QUEST</button><button className={tab==='redeem'?'active':''} onClick={()=>onTab('redeem')}>REDEEM</button><button className={tab==='results'?'active':''} onClick={()=>onTab('results')}>RESULTS</button></nav>{tab==='new'&&<CreatePanel draft={draft} onDraft={onDraft} businesses={businesses} perkValues={perkValues} onPerkDraft={onPerkDraft} onPickLocation={onPickLocation} onSubmit={onCreate}/ >}{tab==='redeem'&&<MyShopPanel client={client}/ >}{tab==='results'&&<><h3>Quest results</h3><MyQuestsPanel client={client} businesses={businesses} onReview={onReview}/></>}</>;
}

function Header({ user, hasShop, onPartner, onAccount }: { user: string; hasShop: boolean; onPartner: () => void; onAccount: () => void }) {
  return <header className="top"><div className="brand"><span className="brand-icon">✦</span><span>DROP<span className="orange">QUEST</span></span><small>QUESTS AT REAL SHOPS · PLAY FREE</small></div><div className="title-plate">QUEST CONTROL</div><div className="top-actions"><button className="partner-head-link" onClick={onPartner}>{hasShop ? 'MY SHOP' : 'FOR BUSINESSES'}</button>{user && <button className="coupons-head-link" onClick={onAccount}>MY COUPONS</button>}<button className="avatar" onClick={onAccount}>{user ? user.slice(0, 1).toUpperCase() : '♙'}</button></div></header>;
}

function MapPanel({ mapContainer, quests, search, placeName, backendLoading, backendError, onRetry, pickLocation, onCancelPick, onSearchChange, onSearch, onLocate, onSelectPlace }: {
  mapContainer: RefObject<HTMLDivElement | null>; quests: Quest[]; search: string; placeName: string;
  backendLoading: boolean; backendError: string; onRetry: () => void;
  pickLocation: boolean; onCancelPick: () => void; onSearchChange: (value: string) => void; onSearch: () => void; onLocate: () => void;
  onSelectPlace: (point: [number, number], label: string) => void;
}) {
  const [suggestions, setSuggestions] = useState<Array<{ label: string; point: [number, number] }>>([]);
  const [muted, setMuted] = useState('');
  useEffect(() => { const query = search.trim(); if (query.length < 2 || query === muted) { setSuggestions([]); return; } let active = true; const timer = window.setTimeout(async () => { try { const url = new URL('https://photon.komoot.io/api/'); url.searchParams.set('q', query); url.searchParams.set('limit', '5'); const result = await photon(url); if (active) setSuggestions((result.features || []).flatMap(f => { const point=f.geometry?.coordinates; const label=f.properties ? featureLabel(f.properties) : ''; return point && label ? [{point,label}] : []; })); } catch { if (active) setSuggestions([]); } }, 450); return () => { active=false; window.clearTimeout(timer); }; }, [search, muted]);
  return <div className={`map-wrap ${pickLocation ? 'is-picking' : ''}`}><div className="map" ref={mapContainer}/><div className="map-shade"/><div className="map-hud"><div className="search-stack"><div className="searchbar"><span>⌕</span><input aria-label="Search city or place" placeholder="Search city or place" value={search} onChange={e=>onSearchChange(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();onSearch();}}}/><button onClick={onSearch}>GO</button><button type="button" onClick={onLocate} aria-label="Locate me">◎</button></div>{suggestions.length>0&&<div className="suggestions">{suggestions.map((item,index)=><button key={`${item.label}-${index}`} onClick={()=>{setMuted(item.label);setSuggestions([]);onSelectPlace(item.point,item.label);}}>{item.label}</button>)}</div>}</div><small className="map-place">{placeName}</small></div>{pickLocation&&<div className="pick-banner">TAP THE MAP TO PLACE QUEST PIN <button onClick={onCancelPick}>CANCEL</button></div>}{quests.length===0&&<div className="map-empty"><Pip pose="point"/><div><b>{backendLoading?'Loading quests…':backendError?'Quests are unavailable right now.':'No quests here yet. Ask a shop to host the first one!'}</b>{backendError&&<button className="primary" onClick={onRetry}>TRY AGAIN</button>}</div></div>}</div>;
}

function QuestBoard({ quests, isAdmin, user, now, center, selectedQuestId, onCreate, onQuest, onTips, onAdmin }: { quests: Quest[]; isAdmin: boolean; user: string; now: number; center: [number, number]; selectedQuestId?: string; onCreate: () => void; onQuest: (quest: Quest) => void; onTips: () => void; onAdmin: () => void }) {
  const visible = quests.filter(quest => quest.status === 'open' || quest.status === 'live');
  const [sheetHeight, setSheetHeight] = useState<'closed' | 'peek' | 'open'>(() => window.matchMedia('(min-width: 901px)').matches ? 'open' : 'closed');
  const expanded = sheetHeight !== 'closed';
  return <aside className={`side quest-sheet ${sheetHeight}`}>
    <div className="quest-sheet-actions"><button className="sheet-toggle" onClick={() => setSheetHeight(value => value === 'closed' ? 'peek' : value === 'peek' ? 'open' : 'closed')} aria-expanded={expanded}><span className="sheet-grip"/><b>{expanded ? 'NEARBY QUESTS' : `⚑ ${visible.length} QUEST${visible.length === 1 ? '' : 'S'} NEARBY`}</b><span>{sheetHeight === 'open' ? 'COLLAPSE −' : sheetHeight === 'peek' ? 'EXPAND ↑' : 'OPEN QUEST LIST ↑'}</span></button></div>
    {expanded && <><div className="quest-list">{visible.map(quest => <article key={quest.id} className={`quest-row ${quest.id === selectedQuestId ? 'selected' : ''}`}><button className="quest-open" onClick={() => onQuest(quest)}><span className={`row-icon ${quest.status}`}>{quest.status === 'open' ? '⚑' : 'ϟ'}</span><span className="row-copy"><b>{quest.title}</b><small>⌖ {quest.host} · {quest.place} · {distanceKm(center, [quest.lng, quest.lat]).toFixed(1)} km</small><small>◷ {countdown(quest, now)} · {quest.players.length}/{quest.max} slots · minimum {quest.min}</small></span><span className="row-reward">Winner gets: {quest.perks?.find(perk => perk.tier === 'winner')?.title || quest.reward}<small>{quest.type.toUpperCase()}</small></span></button></article>)}</div>{visible.length === 0 && <div className="board-empty"><Pip pose="point"/><b>No quests here yet. Browse another place or ask a shop to partner with us.</b></div>}<div className="pip-tip"><Pip/><div><b>PIP’S TIP</b><p>Open a quest to see the shop, task and coupon.</p></div><button aria-label="Pip tips" onClick={onTips}>›</button></div><div className="board-foot">{isAdmin && <button onClick={onAdmin}>SCOUT HQ ↗</button>}</div></>}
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

function QuestDetails({ quest, user, userId, now, onJoin, onPlay, onReport, onJudge }: { quest: Quest; user: string; userId: string | null; now: number; onJoin: () => void; onPlay: () => void; onReport: () => void; onJudge: () => void }) {
  const isJoined = quest.players.includes(user);
  const isHost = Boolean(userId && quest.hostId === userId);
  const canCheckIn = isJoined && quest.status === 'live';
  const winnerCoupon = quest.perks?.find(perk => perk.tier === 'winner')?.title || quest.reward;
  return <><div className="eyebrow">{quest.type.toUpperCase()} · {quest.status.toUpperCase()}</div><h2>{quest.title}</h2><div className="quest-meta"><b>{quest.host} · {quest.place}</b><span>◷ Starts {quest.start}</span><span>Ends {quest.endsAt ? new Date(quest.endsAt).toLocaleString() : 'At the listed quest time'}</span></div><h3>WHAT TO DO</h3><p>{quest.rules}</p>{quest.winnerRule && <p><b>Judging rule:</b> {quest.winnerRule}</p>}<div className="reward-banner"><span>WINNER GETS:</span><b>{winnerCoupon}</b></div>{quest.perks?.filter(perk => perk.tier === 'checkin').map(perk => <p key={perk.tier}><b>Check-in coupon:</b> {perk.title}</p>)}{quest.hasWinner && <div className="winner-result"><b>WINNER · {quest.winnerName || 'Selected player'}</b><span>{quest.winnerReason}</span></div>}{canCheckIn ? <button className="primary full" onClick={onPlay}>I’M HERE →</button> : <button className="primary full" disabled={isJoined ? quest.status !== 'live' : quest.status !== 'open' || quest.players.length >= quest.max} onClick={isJoined ? onPlay : onJoin}>{isJoined ? (quest.status === 'live' ? 'I’M HERE →' : 'JOINED · WAIT FOR START') : 'PLAY · JOIN FREE →'}</button>}{isJoined && !canCheckIn && quest.status === 'live' && <button className="primary full" onClick={onPlay}>I’M HERE →</button>}{user && quest.hostId !== user && <button className="plain report-link" onClick={onReport}>Report this quest</button>}{isHost && quest.creative && quest.status === 'ended' && !quest.hasWinner && <button className="primary full" onClick={onJudge}>CHOOSE WINNER</button>}</>;
}

function LoginPanel({ backendEnabled, onLogin }: { backendEnabled: boolean; onLogin: (name: string, email: string, birthDate: string) => void }) {
  return <><div className="eyebrow">SCOUT ID</div><h2>Welcome, explorer</h2><p>Save your quests and team up with nearby scouts.</p><form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); onLogin(String(form.get('name') || 'Scout'), String(form.get('email') || ''), String(form.get('birth_date') || '')); }}><label>Your scout name</label><input required name="name" maxLength={40} placeholder="e.g. FoxScout"/><label>Email</label><input required type="email" name="email" placeholder="you@example.com"/>{backendEnabled ? <><label>Date of birth (18+)</label><input required type="date" name="birth_date" max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0,10)}/></> : <label className="age-check"><input type="checkbox" name="adult" required/> I confirm that I am 18 or older.</label>}<button className="primary full">CONTINUE WITH EMAIL →</button></form><small className="fine">{backendEnabled ? 'We send a one-time sign-in link. Your date of birth is checked by the server and is never public.' : 'Demo sign-in stays on this device. Live email sign-in is available when Supabase is configured.'}</small></>;
}

function CreatePanel({ draft, onDraft, businesses, perkValues, onPerkDraft, onPickLocation, onSubmit }: { draft: QuestDraft; onDraft: (value: Partial<QuestDraft>) => void; businesses: PartnerBusiness[]; perkValues: PartnerPerkDraft; onPerkDraft: (value: Partial<PartnerPerkDraft>) => void; onPickLocation: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const treasure = draft.type.toLowerCase().includes('treasure');
  const minStart = new Date(Date.now() + 60_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  return <><div className="eyebrow">MY SHOP · NEW QUEST</div><h2>Create a quest</h2><p>Players always join free. The winner coupon is required.</p><form onSubmit={onSubmit}><label>Quest name</label><input required maxLength={100} value={draft.title} onChange={e => onDraft({title:e.target.value})}/><label>Quest type</label><select value={draft.type} onChange={e => onDraft({type:e.target.value})}><option>Treasure hunt</option><option>Photo quest</option><option>Creative challenge</option></select><label>What players must do</label><textarea required rows={3} value={draft.rules} onChange={e => onDraft({rules:e.target.value})}/><div className="two"><div><label>Start</label><input required type="datetime-local" min={minStart} value={draft.start} onChange={e => onDraft({start:e.target.value})}/></div><div><label>End</label><input required type="datetime-local" min={draft.start || minStart} value={draft.end} onChange={e => onDraft({end:e.target.value})}/></div></div><label>Shop / quest location</label><div className="place-picker"><input required value={draft.place} onChange={e => onDraft({place:e.target.value})} placeholder="Shop address or public place"/><button type="button" className="plain" onClick={onPickLocation}>PICK ON MAP</button></div>{treasure ? <><label>Secret code</label><input required minLength={4} maxLength={60} autoComplete="new-password" value={draft.huntCode} onChange={e => onDraft({huntCode:e.target.value})}/></> : <><label>Judging rule</label><textarea required minLength={8} rows={2} value={draft.winnerRule} onChange={e => onDraft({winnerRule:e.target.value})} placeholder="How should the winner be chosen?"/></>}<label>Partner shop</label><select required value={perkValues.businessId || businesses.find(shop => shop.status === 'active')?.id || ''} onChange={e => onPerkDraft({businessId:e.target.value})}><option value="">Choose an active shop</option>{businesses.filter(shop=>shop.status==='active').map(shop=><option key={shop.id} value={shop.id}>{shop.name} · {shop.address}</option>)}</select><label>Winner coupon · required</label><input required minLength={3} maxLength={80} value={perkValues.winnerTitle} onChange={e => onPerkDraft({winnerTitle:e.target.value})} placeholder="e.g. Free pastry"/><label>Coupon for everyone who checks in · optional</label><input maxLength={80} value={perkValues.checkinTitle} onChange={e => onPerkDraft({checkinTitle:e.target.value})} placeholder="e.g. 10% off today"/><button className="primary full">SUBMIT QUEST FOR APPROVAL</button></form></>;
}

function CheckInPanel({ quest, onVerified, onBack, notify }: { quest: Quest; onVerified: (point: [number, number]) => void; onBack: () => void; notify: (message: string) => void }) {
  return <><div className="eyebrow">FIELD CHECK-IN · {quest.type.toUpperCase()}</div><h2>At the quest spot?</h2><p>Check in within 100 metres of this public location. The server validates the coordinates.</p><button className="primary full" onClick={() => requestCurrentPosition(point => {
    if (!supabase) {
      const distance = Math.hypot((point[1] - quest.lat) * 111, (point[0] - quest.lng) * 85);
      if (distance >= .1) { notify('Move closer to the quest spot first.'); return; }
    }
    onVerified(point);
  }, () => notify('Location unavailable. Allow location access over HTTPS or search for the quest place.'))}>◎ I’M HERE · VERIFY LOCATION</button><button className="plain full" onClick={onBack}>BACK TO QUEST</button></>;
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
  }}><input name="code" required autoComplete="off" placeholder="Enter clue code"/><button className="primary full">SUBMIT CLUE →</button></form>{error && <p className="form-error" role="alert">{error}</p>}<small className="fine">The clue code is checked by the server and is never included in public quest details.</small></>;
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
