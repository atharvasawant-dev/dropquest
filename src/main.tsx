import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, Marker } from 'maplibre-gl';
import { createClient } from '@supabase/supabase-js';
import { AdminPartnersPanel, MyCouponsPanel, MyQuestsPanel, MyShopPanel, PartnerRequestPanel, QuestPerkList, friendlyPerkError, type PartnerBusiness, type QuestPerk } from './perks';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';

type QuestStatus = 'open' | 'live' | 'ended' | 'pending' | 'cancelled';
type Quest = {
  id: string; title: string; type: string; kind: string; reward: string; place: string;
  lat: number; lng: number; start: string; min: number; max: number;
  players: string[]; joined?: boolean; playerCount?: number; winnersFound?: number; winnerLimit?: number; status: QuestStatus; rules: string; winnerRule?: string; winnerName?: string; winnerReason?: string; endsAt?: number; hasWinner?: boolean; host: string; hostId?: string; rewardKind?: 'none' | 'badge' | 'voucher' | 'money'; creative?: boolean; sponsored?: boolean; perks?: QuestPerk[]; isDemo?: boolean; startsAt: number; demoCode?: string; rewardStatus?: string; isWinner?: boolean;
};
type QuestDraft = { title: string; type: string; kind: 'treasure' | 'photo' | 'custom'; winnerChoice: 'secret' | 'best_media' | 'first_arrive' | 'shop_game' | 'own'; ownUpload: boolean; reward: string; rewardKind: 'none'; huntCode: string; start: string; end: string; place: string; min: string; max: string; rules: string; winnerRule: string };
type RetryCoupons = { challengeId: string; businessId: string; winners: number; playerLimit: number; validDays: number; checkinTitle: string; checkinTerms: string; winnerTitle: string; winnerTerms: string };
type PartnerPerkDraft = { businessId: string; checkinTitle: string; checkinTerms: string; checkinClaims: string; checkinDays: string; winnerTitle: string; winnerTerms: string; winnerClaims: string; winnerDays: string };
type Panel = '' | 'quest' | 'login' | 'profileSetup' | 'create' | 'play' | 'code' | 'upload' | 'admin' | 'result' | 'report' | 'alerts' | 'profile' | 'judge' | 'partner' | 'shop' | 'coupons';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

function friendlyServerError(message: string) {
  const raw = message.trim();
  const lower = raw.toLowerCase();
  if (lower.includes('email address not authorized') || lower.includes('email not authorized')) return 'This email address is not authorized for this staging project. Ask the project administrator to allow it.';
  if (lower.includes('rate limit') || (lower.includes('email') && lower.includes('too many')) || lower.includes('only request this after')) return 'Email sign-in was requested too often. Wait before trying again; the default email service allows only a few messages per hour.';
  if (lower.includes('invalid login credentials')) return 'That email or password is incorrect. Check them and try again.';
  if (lower.includes('email not confirmed')) return 'Confirm your email from the link we sent, then try logging in again.';
  if (lower.includes('user already registered')) return 'An account already exists for this email. Choose Log in instead.';
  if (lower.includes('password should be at least 8 characters') || lower.includes('password must be at least 8')) return 'Choose a password with at least 8 characters.';
  if (lower.includes('signup is disabled') || lower.includes('signups not allowed')) return 'Account creation is currently unavailable. Please contact the site administrator.';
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
  const players: string[] = [];
  const startsAt = new Date(String(row.starts_at)).getTime();
  const kind = String(row.kind || 'treasure');
  const fallbackType = kind === 'treasure' ? 'Treasure hunt' : kind === 'photo' ? 'Photo quest' : kind === 'custom' ? 'Shop picks from people who came' : 'Creative';
  const typeLabel = String(row.type_label || '').trim();
  return {
    id: String(row.id), title: String(row.title || 'Quest'), type: typeLabel || fallbackType, kind,
    reward: String(row.reward_label || 'No reward'), place: String(row.place_label || 'Public place'),
    lng: Number(row.lng), lat: Number(row.lat), start: new Date(startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }), startsAt,
    endsAt: row.ends_at ? new Date(String(row.ends_at)).getTime() : undefined,
    min: Number(row.min_players || 2), max: Number(row.max_players || 8), players, joined, playerCount,
    winnersFound: Number(row.winners_found || 0), winnerLimit: Number(row.winner_limit || 1),
    status: String(row.status || 'open') as QuestStatus, rules: String(row.rules || ''), winnerRule: String(row.winner_rule || ''), winnerName: String(row.winner_name || ''), winnerReason: String(row.winner_reason || ''), hasWinner: Boolean(row.has_winner), host: String(row.host_name || 'Scout'),
    creative: kind !== 'treasure', isDemo: false, sponsored: false,
    hostId: String(row.host_id || ''), rewardKind: String(row.reward_kind || 'none') as Quest['rewardKind'], rewardStatus: String(row.reward_status || 'not_applicable'), isWinner: Boolean(row.is_winner),
  };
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

function readLastSearch(): { point: [number, number]; label: string } | null {
  try { const value = JSON.parse(window.localStorage.getItem('dropquest-last-search') || 'null') as { point?: unknown; label?: unknown } | null; return value && isValidPoint(value.point) && typeof value.label === 'string' && value.label ? { point: value.point, label: value.label } : null; }
  catch { return null; }
}

function readCouponRetries(): Record<string, RetryCoupons> {
  try { return JSON.parse(window.sessionStorage.getItem('dropquest-coupon-retries') || '{}') as Record<string, RetryCoupons>; }
  catch { return {}; }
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

function localDateTimeAfter(offsetMs: number) { const date = new Date(Date.now() + offsetMs); return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`; }

function countdown(quest: Quest, now: number) {
  if (quest.status === 'cancelled') return 'Cancelled';
  if (quest.status === 'ended') return 'Ended';
  if (quest.status === 'live') { const seconds = Math.max(0, Math.floor(((quest.endsAt || now) - now) / 1000)); return `Time left ${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
  const remaining = quest.startsAt - now;
  if (remaining <= 0) return (quest.playerCount || 0) >= quest.min ? 'Starting now' : 'Cancelled';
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
  const [shopTab, setShopTab] = useState<'new' | 'myquests' | 'redeem'>('new');
    const [user, setUser] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [backendIsAdmin, setIsAdmin] = useState(false);
  const [backendLoading, setBackendLoading] = useState(Boolean(supabase));
  const [backendError, setBackendError] = useState('');
  const [alerts, setAlerts] = useState<Array<{ id: string; challenge_id: string | null; kind: string; created_at: string }>>([]);
  const [nearbyAlertsOn, setNearbyAlertsOn] = useState(false);
  const notifiedNearbyIds = useRef(new Set<string>());
  const [toast, setToast] = useState('');
  const [toastPose, setToastPose] = useState<'happy' | 'sad' | 'point'>('happy');
  const [soundOn, setSoundOn] = useState(false);
  const [search, setSearch] = useState('');
  const [center, setCenter] = useState<[number, number]>(() => readLastSearch()?.point || [77.5946, 12.9716]);
  const [userPosition, setUserPosition] = useState<[number, number] | null>(null);
  const [placeName, setPlaceName] = useState(() => readLastSearch()?.label || 'Finding your area…');
  const [hasLocation, setHasLocation] = useState(false);
  const [radius, setRadius] = useState(10_000);
  const [pickLocation, setPickLocation] = useState(false);
  const [draftPoint, setDraftPoint] = useState<[number, number] | null>(null);
  const [draft, setDraft] = useState<QuestDraft>({ title: '', type: 'Treasure hunt', kind: 'treasure', winnerChoice: 'secret', ownUpload: true, reward: '', rewardKind: 'none', huntCode: '', start: localDateTimeAfter(10 * 60_000), end: localDateTimeAfter(130 * 60_000), place: '', min: '500', max: '1', rules: '', winnerRule: 'The first players with the secret code win.' });
  const [partnerBusinesses, setPartnerBusinesses] = useState<PartnerBusiness[]>([]);
  const [partnerPerkDraft, setPartnerPerkDraft] = useState<PartnerPerkDraft>({ businessId: '', checkinTitle: '', checkinTerms: '', checkinClaims: '500', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
  const [retryCouponsByQuest, setRetryCouponsByQuest] = useState<Record<string, RetryCoupons>>(() => readCouponRetries());
  const [publishedQuestId, setPublishedQuestId] = useState('');
  const [partnerAdminOpen, setPartnerAdminOpen] = useState(false);
  const [createStep, setCreateStep] = useState(0);

  const [confetti, setConfetti] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());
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

  async function refreshAdminStatus() {
    if (!supabase) return;
    const { error } = await supabase.rpc('admin_partner_requests');
    setIsAdmin(!error);
  }

  async function refreshAlerts(forUserId: string | null = userId) {
    if (!supabase || !forUserId) { setAlerts([]); return; }
    const { data } = await supabase.from('in_app_alerts').select('id,challenge_id,kind,created_at').is('read_at', null).order('created_at', { ascending: false }).limit(30);
    const next = (data || []) as typeof alerts;
    setAlerts(next);
    if (nearbyAlertsOn) {
      for (const alert of next) {
        if (alert.kind !== 'nearby_quest' || notifiedNearbyIds.current.has(alert.id)) continue;
        notifiedNearbyIds.current.add(alert.id);
        const quest = questsRef.current.find(item => item.id === alert.challenge_id);
        if (!quest) continue;
        notify(`Pip: A quest is nearby — ${quest.title}`);
        if ('serviceWorker' in navigator && Notification.permission === 'granted') {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification('DropQuest · Nearby quest', { body: quest.title, tag: `dq-${quest.id}`, data: { questId: quest.id } });
        }
      }
    }
  }

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const onMessage = (event: MessageEvent<{ questId?: string }>) => { const quest = questsRef.current.find(item => item.id === event.data?.questId); if (quest) { setSelectedQuest(quest); setPanel('quest'); } };
      navigator.serviceWorker.addEventListener('message', onMessage);
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      return () => navigator.serviceWorker.removeEventListener('message', onMessage);
    }
  }, []);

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
        if (active) setPanel(current => current === 'login' || current === 'profileSetup' ? '' : current);
      } else if (authUser && active) {
        setPanel('profileSetup');
      }
      await refreshLiveQuests(displayName);
      if (authUser) await refreshAdminStatus(); else setIsAdmin(false);
      await refreshAlerts(authUser?.id || null);
    }
    void client.auth.getSession().then(({ data }) => applySession(data.session)).catch(() => setBackendError('Could not read your sign-in session.'));
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => { window.setTimeout(() => { void applySession(session); }, 0); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const timer = window.setInterval(() => { void refreshLiveQuests(); void refreshAlerts(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [userId]);

  useEffect(() => {
    if (!supabase || !userId || !nearbyAlertsOn || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(position => {
      const p = position.coords;
      if (Number.isFinite(p.latitude) && Number.isFinite(p.longitude)) void supabase.rpc('set_nearby_alert_area', { p_lat: p.latitude, p_lng: p.longitude, p_radius_km: 3 });
      const current: [number, number] = [p.longitude, p.latitude];
      for (const quest of questsRef.current) {
        if ((quest.status === 'open' || quest.status === 'live') && isValidQuest(quest) && distanceKm(current, [quest.lng, quest.lat]) <= 1) {
          if (notifiedNearbyIds.current.has(quest.id)) continue;
          notifiedNearbyIds.current.add(quest.id);
          notify(`Pip: ${quest.title} is within 1 km.`);
          if ('serviceWorker' in navigator && Notification.permission === 'granted') void navigator.serviceWorker.ready.then(reg => reg.showNotification('DropQuest · Quest within 1 km', { body: quest.title, tag: `dq-${quest.id}`, data: { questId: quest.id } }));
        }
      }
    }, () => undefined, { enableHighAccuracy: false, maximumAge: 30_000, timeout: 10_000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [userId, nearbyAlertsOn]);

  useEffect(() => {
    requestCurrentPosition(async point => {
      setCenter(point);
      setUserPosition(point);
      setHasLocation(true);
      mapRef.current?.flyTo({ center: point, zoom: 13 });
      try { setPlaceName(await reversePlace(point) || 'Near you'); }
      catch { setPlaceName('Near you'); }
    }, () => { setUserPosition(null); setHasLocation(false); setPlaceName(readLastSearch()?.label || 'Location unavailable · Search a city'); });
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
    if (!mapContainer.current || mapRef.current) return;
    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container: mapContainer.current,
        center: isValidPoint(center) ? center : [77.5946, 12.9716],
        zoom: 13,
        style: 'https://tiles.openfreemap.org/styles/liberty',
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
        setShopTab('new'); setPanel('shop');
      }).catch(() => { setShopTab('new'); setPanel('shop'); });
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
          const status: QuestStatus = (quest.playerCount || 0) >= quest.min ? 'live' : 'cancelled';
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
    const visible = items.filter(quest => isValidQuest(quest) && (quest.status === 'open' || quest.status === 'live'));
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


  async function toggleNearbyAlerts() {
    if (!supabase || !userId) { notify('Sign in to set private nearby alerts.'); return; }
    if (nearbyAlertsOn) {
      const { error } = await supabase.rpc('clear_nearby_alert_area');
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      setNearbyAlertsOn(false); notify('Nearby location alerts are off.'); return;
    }
    if (!('Notification' in window)) { notify('This browser does not support notifications.', 'sad'); return; }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') { notify('Allow notifications to turn on nearby quest alerts.', 'sad'); return; }
    requestCurrentPosition(async point => {
      const { error } = await supabase!.rpc('set_nearby_alert_area', { p_lat: point[1], p_lng: point[0], p_radius_km: 3 });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      setNearbyAlertsOn(true); notify('Nearby alerts are on. Your exact alert area is private.');
    }, () => notify('Allow location access over HTTPS to turn on nearby alerts.', 'sad'));
  }


  async function submitReport(reason: string) {
    if (supabase && selectedQuest) {
      const { error } = await supabase.rpc('create_report', { p_challenge_id: selectedQuest.id, p_target_user_id: selectedQuest.hostId || null, p_reason: reason });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
    }
    setPanel(''); notify('Report sent to Scout HQ. Thanks for helping keep quests safe.', 'point');
  }

  async function selectCreativeWinner(winnerId: string, reason: string, adminDecision = false): Promise<boolean> {
    if (!supabase || !selectedQuest) return false;
    const { data, error } = await supabase.rpc(adminDecision ? 'admin_select_winner' : 'select_winner', { p_challenge_id: selectedQuest.id, p_winner_id: winnerId, p_reason: reason });
    if (error) { notify(friendlyServerError(error.message), 'sad'); return false; }
    const position = Number(data?.position || (selectedQuest.winnersFound || 0) + 1);
    const winnerLimit = Number(data?.winner_limit || selectedQuest.winnerLimit || 1);
    const allWinnersSelected = position >= winnerLimit;
    setSelectedQuest(current => current ? { ...current, status: 'ended', winnersFound: position, winnerLimit, isWinner: userId === winnerId, hasWinner: allWinnersSelected, winnerName: String(data?.winner_name || 'Selected scout'), winnerReason: String(data?.winner_reason || reason.trim()), rewardStatus: current.rewardStatus && current.rewardStatus !== 'not_applicable' ? 'winner_declared' : current.rewardStatus } : current);
    await refreshLiveQuests();
    if (allWinnersSelected) { setPanel('coupons'); setConfetti(true); window.setTimeout(() => setConfetti(false), 2600); }
    notify(allWinnersSelected ? 'Pip: “All winners are in. Nice work, scouts!”' : `Pip: “Winner ${position} of ${winnerLimit} chosen. Pick the next entry.”`, 'point');
    return true;
  }

  async function joinQuest(quest: Quest) {
    if (!user) { setSelectedQuest(quest); setPanel('login'); notify('Sign in to play this quest'); return; }
    if (supabase) {
      const { error } = await supabase.rpc('join_challenge', { p_challenge_id: quest.id });
      if (error && !error.message.toLowerCase().includes('you already joined this quest')) { notify(friendlyServerError(error.message), 'sad'); return; }
      await refreshLiveQuests();
      const updatedQuest = { ...quest, joined: true, playerCount: (quest.playerCount || 0) + Number(!quest.joined) };
      setSelectedQuest(updatedQuest);
      setPanel('quest');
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

  async function saveQuestCoupons(value: RetryCoupons): Promise<string[]> {
    if (!supabase) return ['Connect to Supabase before saving coupons.'];
    const failures: string[] = [];
    for (const perk of [
      { tier: 'checkin', title: value.checkinTitle, terms: value.checkinTerms, claims: value.playerLimit },
      { tier: 'winner', title: value.winnerTitle, terms: value.winnerTerms, claims: value.winners },
    ]) {
      const { error } = await supabase.rpc('set_quest_perk', { p_challenge_id: value.challengeId, p_business_id: value.businessId, p_tier: perk.tier, p_title: perk.title.trim(), p_terms: perk.terms.trim(), p_max_claims: perk.claims, p_valid_days: value.validDays });
      if (error) failures.push(friendlyPerkError(error.message));
    }
    return failures;
  }

  function rememberCouponRetry(value: RetryCoupons) {
    setRetryCouponsByQuest(current => {
      const next = { ...current, [value.challengeId]: value };
      window.sessionStorage.setItem('dropquest-coupon-retries', JSON.stringify(next));
      return next;
    });
  }

  function forgetCouponRetry(id: string) {
    setRetryCouponsByQuest(current => {
      const next = { ...current }; delete next[id];
      window.sessionStorage.setItem('dropquest-coupon-retries', JSON.stringify(next));
      return next;
    });
  }

  const [retryingQuestId, setRetryingQuestId] = useState('');
  async function retryQuestCoupons(id: string) {
    const saved = retryCouponsByQuest[id];
    if (!saved) { notify('Coupon details are no longer available. Open New quest and submit the coupons again.', 'sad'); return; }
    setRetryingQuestId(id);
    const failures = await saveQuestCoupons(saved);
    setRetryingQuestId('');
    if (failures.length) { notify(`This quest is not published yet. ${failures[0]}`, 'sad'); return; }
    forgetCouponRetry(id);
    await refreshLiveQuests();
    setPublishedQuestId(id);
    notify('Your quest is on the map.');
  }

  async function createQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const winners = Number(draft.max);
    const playerLimit = Number(draft.min);
    const startsAt = new Date(draft.start).getTime();
    const endsAt = new Date(draft.end).getTime();
    if (!Number.isFinite(startsAt) || startsAt <= Date.now()) { notify('Choose a start time in the future.'); return; }
    if (!Number.isFinite(endsAt) || endsAt <= startsAt) { notify('Choose an end time after the start time.'); return; }
    if (draft.title.trim().length < 4 || draft.type.trim().length < 3 || draft.type.trim().length > 40 || draft.rules.trim().length < 10 || draft.rules.trim().length > 3000) { notify('Check the quest name, type label (3–40), and task (10–3000 characters).'); return; }
    if (draft.winnerRule.trim().length < 8 || draft.winnerRule.trim().length > 1000) { notify('The winner rule must be 8–1000 characters.'); return; }
    if (!Number.isInteger(winners) || winners < 1 || winners > 100) { notify('Choose 1 to 100 winners.'); return; }
    if (!Number.isInteger(playerLimit) || playerLimit < 2 || playerLimit > 500) { notify('Player limit must be 2 to 500.'); return; }
    if (draft.kind === 'treasure' && draft.huntCode.trim().length < 4) { notify('Secret code must be at least 4 characters.'); return; }
    const requestedPerks = [
      { tier: 'checkin', title: partnerPerkDraft.checkinTitle, terms: partnerPerkDraft.checkinTerms, days: partnerPerkDraft.checkinDays },
      { tier: 'winner', title: partnerPerkDraft.winnerTitle, terms: partnerPerkDraft.winnerTerms, days: partnerPerkDraft.winnerDays },
    ];
    if (requestedPerks.some(perk => perk.title.trim().length < 3 || perk.title.trim().length > 80 || perk.terms.length > 500 || !Number.isInteger(Number(perk.days)) || Number(perk.days) < 1 || Number(perk.days) > 90)) { notify('Coupon titles must be 3–80 characters, terms up to 500, and validity 1–90 days.'); return; }
    if (!partnerPerkDraft.businessId && !partnerBusinesses.some(shop => shop.status === 'active')) { notify('Choose the partner shop for these coupons.'); return; }
    if (supabase) {
      const point = draftPoint || center;
      const businessId = partnerPerkDraft.businessId || partnerBusinesses.find(shop => shop.status === 'active')?.id || '';
      const { data: challengeId, error } = await supabase.rpc('create_challenge', {
        p_title: draft.title.trim(), p_kind: draft.kind,
        p_reward_label: 'No reward', p_reward_kind: 'none', p_place_label: draft.place.trim(),
        p_reward_amount: null, p_currency: null, p_country_code: null,
        p_lat: point[1], p_lng: point[0], p_starts_at: new Date(startsAt).toISOString(),
        p_min_players: 2, p_max_players: playerLimit, p_rules: draft.rules.trim(),
        p_winner_rule: draft.winnerRule.trim(),
        p_ends_at: new Date(endsAt).toISOString(), p_hunt_code: draft.kind === 'treasure' ? draft.huntCode.trim() : null,
        p_type_label: draft.type.trim(),
      });
      if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
      const retryValue: RetryCoupons = { challengeId: String(challengeId), businessId, winners, playerLimit, validDays: Number(partnerPerkDraft.winnerDays), checkinTitle: partnerPerkDraft.checkinTitle, checkinTerms: partnerPerkDraft.checkinTerms, winnerTitle: partnerPerkDraft.winnerTitle, winnerTerms: partnerPerkDraft.winnerTerms };
      rememberCouponRetry(retryValue);
      const couponErrors = await saveQuestCoupons(retryValue);
      setDraftPoint(null);
      setDraft({ title: '', type: 'Treasure hunt', kind: 'treasure', winnerChoice: 'secret', ownUpload: true, reward: '', rewardKind: 'none', huntCode: '', start: localDateTimeAfter(10 * 60_000), end: localDateTimeAfter(130 * 60_000), place: '', min: '500', max: '1', rules: '', winnerRule: 'The first players with the secret code win.' });
      setPartnerPerkDraft({ businessId, checkinTitle: '', checkinTerms: '', checkinClaims: '500', checkinDays: '7', winnerTitle: '', winnerTerms: '', winnerClaims: '1', winnerDays: '7' });
      setShopTab('myquests'); setPanel('shop');
      if (couponErrors.length) {
        setPublishedQuestId('');
        notify(`This quest is not published yet. ${couponErrors[0]} Use Retry coupons from My quests.`, 'sad');
        return;
      }
      forgetCouponRetry(String(challengeId));
      await refreshLiveQuests();
      setPublishedQuestId(String(challengeId));
      notify('Your quest is on the map.');
      return;
    }
    notify('Connect the partner app to Supabase before submitting quests.', 'sad');
  }  async function searchCity() {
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
      window.localStorage.setItem('dropquest-last-search', JSON.stringify({ point: destination, label }));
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
    }, () => { setUserPosition(null); setHasLocation(false); setPlaceName(readLastSearch()?.label || 'Location unavailable'); notify('Location unavailable. Turn on location or search a place.'); });
  }

  function requestCreate() {
    if (!user) { setPanel('partner'); notify('Sign in to request partner access.'); return; }
    if (!partnerBusinesses.some(shop => shop.status === 'active')) { setPanel('partner'); return; }
    setDraftPoint(null);
    setShopTab('new');
    setPanel('shop');
  }

  const nearbyQuests = quests.filter(quest => isValidQuest(quest) && quest.status !== 'pending' && (!hasLocation || radius >= 10_000 || distanceKm(center, [quest.lng, quest.lat]) <= radius));
  const filteredQuests = nearbyQuests.filter(quest => quest.status === 'open' || quest.status === 'live');
  const isAdmin = backendIsAdmin;

  return (
    <main className="shell">
      <Header user={user} hasShop={partnerBusinesses.length > 0} onPartner={() => setPanel(partnerBusinesses.length > 0 ? 'shop' : 'partner')} onAccount={() => setPanel(user ? 'coupons' : 'login')} />
      <section className="game">
        <MapPanel
          mapContainer={mapContainer} quests={filteredQuests} search={search} onSearchChange={setSearch} backendLoading={backendLoading} backendError={backendError} onRetry={() => void refreshLiveQuests()}
          placeName={placeName} hasLocation={hasLocation} pickLocation={pickLocation} onCancelPick={() => setPickLocation(false)} onCreate={requestCreate}
          onSelectPlace={(point, label) => { setCenter(point); setPlaceName(label); setHasLocation(true); setSearch(label); window.localStorage.setItem('dropquest-last-search', JSON.stringify({ point, label })); mapRef.current?.flyTo({ center: point, zoom: 12 }); }}
          onSearch={searchCity} onLocate={locateMe}
        />
        <QuestBoard quests={filteredQuests} isAdmin={isAdmin} user={user} now={clockNow} center={center} selectedQuestId={selectedQuest?.id} onCreate={requestCreate} onQuest={quest => { setSelectedQuest(quest); setPanel('quest'); }} onTips={() => notify('Pip: Open a quest to see the shop, task and coupon.')} onAdmin={() => setPanel('admin')} />
      </section>
      <BottomNav user={user} hasShop={partnerBusinesses.some(shop => shop.status === 'active')} isAdmin={isAdmin} onMap={() => setPanel('')} onCoupons={() => user ? setPanel('coupons') : setPanel('login')} onAccount={() => setPanel(user ? 'profile' : 'login')} onBusiness={() => setPanel(partnerBusinesses.some(shop => shop.status === 'active') ? 'shop' : 'partner')} onAlerts={() => setPanel('alerts')} onAdmin={() => setPanel('admin')} alertCount={alerts.length}/>
      {panel && (
        <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) setPanel(''); }}>
          <section className={`modal ${panel === 'quest' ? 'quest-modal' : ''}`}>
            <button className="close" onClick={() => setPanel('')} aria-label="Close">×</button>
            {panel === 'quest' && selectedQuest && <QuestDetails quest={selectedQuest} user={user} userId={userId} now={clockNow} onJoin={() => joinQuest(selectedQuest)} onPlay={() => setPanel('play')} onReport={() => setPanel('report')} onJudge={() => setPanel('judge')} />}
            {panel === 'login' && <LoginPanel
              backendEnabled={Boolean(supabase)}
              onCreateAccount={async (email, password) => {
                if (!supabase) return { error: 'Sign-in is unavailable until this app is connected to Supabase.' };
                const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
                if (error) return { error: friendlyServerError(error.message) };
                if (data.session) { setPanel('profileSetup'); return { message: 'Account created. Finish your profile to continue.' }; }
                return { message: 'Check your email to confirm your account. After you open the link, we’ll ask for your name and birth date.' };
              }}
              onLogIn={async (email, password) => {
                if (!supabase) return { error: 'Sign-in is unavailable until this app is connected to Supabase.' };
                const { data, error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) return { error: friendlyServerError(error.message) };
                if (!data.user?.user_metadata?.birth_date) setPanel('profileSetup'); else setPanel('');
                return { message: data.user?.user_metadata?.birth_date ? 'You’re logged in.' : 'Welcome back. Finish your profile to continue.' };
              }}
              onEmailLink={async email => {
                if (!supabase) return { error: 'Sign-in is unavailable until this app is connected to Supabase.' };
                const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin } });
                return error ? { error: friendlyServerError(error.message) } : { message: 'Check your email for a secure sign-in link.' };
              }}
            />}
            {panel === 'profileSetup' && <ProfileSetupPanel defaultName={user} onSave={async (name, birthDate) => {
              if (!supabase) return 'Profile setup needs a connected Supabase project.';
              const { data: current, error: currentError } = await supabase.auth.getUser();
              if (currentError || !current.user) return 'Your sign-in session expired. Log in again to finish your profile.';
              const { error: updateError } = await supabase.auth.updateUser({ data: { display_name: name, birth_date: birthDate } });
              if (updateError) return friendlyServerError(updateError.message);
              const { error } = await supabase.rpc('complete_profile', { p_display_name: name, p_birth_date: birthDate });
              if (error) return friendlyServerError(error.message);
              setUser(name); setUserId(current.user.id); setPanel('');
              await refreshLiveQuests(name); await refreshAdminStatus(); await refreshAlerts(current.user.id);
              return '';
            }} />}
            {panel === 'play' && selectedQuest && <CheckInPanel quest={selectedQuest} onVerified={async point => {
              if (supabase) {
                const { error } = await supabase.rpc('check_in', { p_challenge_id: selectedQuest.id, p_lat: point[1], p_lng: point[0] });
                if (error) { notify(friendlyServerError(error.message), 'sad'); return; }
              }
              const perkMessage = await earnedPerkMessage(selectedQuest);
              if (selectedQuest.winnersFound !== undefined && selectedQuest.winnerLimit !== undefined && selectedQuest.winnersFound >= selectedQuest.winnerLimit) { setPanel('coupons'); notify(perkMessage || 'Check-in verified. All winners are found; your discount is in My Coupons.', perkMessage ? 'point' : 'happy'); return; }
              if (selectedQuest.kind === 'custom') { await refreshLiveQuests(); setPanel('coupons'); notify(perkMessage || 'Pip: “You’re checked in. The shop can choose from players who came.”', perkMessage ? 'point' : 'happy'); return; }
              setPanel(selectedQuest.kind === 'photo' ? 'upload' : 'code'); notify(perkMessage || 'Location verified!', perkMessage ? 'point' : 'happy');
            }} onBack={() => setPanel('quest')} notify={notify} />}
            {panel === 'code' && selectedQuest && <CodePanel challengeId={selectedQuest.id} expectedCode={selectedQuest.demoCode} onWrong={() => notify('Pip: “That code doesn’t match. Check the clue and try again.”', 'sad')} onComplete={async winner => {
              if (supabase) await refreshLiveQuests();
      const winningQuest = selectedQuest;
      setSelectedQuest(current => current ? { ...current, winnersFound: (current.winnersFound || 0) + 1, isWinner: true, hasWinner: true, winnerName: winner?.name || user, winnerReason: winner?.reason || 'First checked-in participant to submit the correct clue code', rewardStatus: current.rewardStatus && current.rewardStatus !== 'not_applicable' ? 'winner_declared' : current.rewardStatus } : current);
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
            {panel === 'result' && <MyCouponsPanel client={supabase} quests={quests} displayName={user}/>}
            {panel === 'report' && selectedQuest && <ReportPanel quest={selectedQuest} onCancel={() => setPanel('quest')} onSubmit={submitReport} />}
            {panel === 'judge' && selectedQuest && <JudgePanel quest={selectedQuest} isAdmin={isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000} onPick={(winnerId, reason) => selectCreativeWinner(winnerId, reason, isAdmin && selectedQuest.endsAt !== undefined && clockNow >= selectedQuest.endsAt + 24 * 60 * 60_000)} />}
            {panel === 'alerts' && <AlertsPanel alerts={alerts} quests={quests} onOpen={async alert => {
              if (supabase) await supabase.from('in_app_alerts').update({ read_at: new Date().toISOString() }).eq('id', alert.id);
              await refreshAlerts();
              const quest = quests.find(item => item.id === alert.challenge_id);
              if (quest) { setSelectedQuest(quest); setPanel('quest'); } else setPanel('');
            }} onToggleNearby={toggleNearbyAlerts} enabled={nearbyAlertsOn} />}
            {panel === 'profile' && <AccountPanel user={user} onSignOut={async () => { if (supabase) await supabase.auth.signOut(); setUser(''); setUserId(null); setPartnerBusinesses([]); setPanel(''); }} />}
            {panel === 'partner' && <PartnerRequestPanel client={supabase} signedIn={Boolean(userId || (!supabase && user))} onSignIn={() => setPanel('login')}/>}
            {panel === 'shop' && <MyShopHub tab={shopTab} onTab={setShopTab} client={supabase} draft={draft} onDraft={value => setDraft(current => ({...current,...value}))} perkValues={partnerPerkDraft} onPerkDraft={value => setPartnerPerkDraft(current => ({...current,...value}))} onPickLocation={() => {setPanel('');setPickLocation(true);}} onCreate={createQuest} businesses={partnerBusinesses} retryableIds={Object.keys(retryCouponsByQuest)} retryingId={retryingQuestId} publishedQuestId={publishedQuestId} onRetry={retryQuestCoupons} onView={id => { const item = quests.find(q => q.id === id); if (item) { setSelectedQuest(item); setPanel('quest'); } else { setPanel(''); notify('Your quest is on the map.'); } }} onReview={id => {const item=quests.find(q=>q.id===id);if(item){setSelectedQuest(item);setPanel('judge');}}} />}
            {panel === 'coupons' && <MyCouponsPanel client={supabase} quests={quests} displayName={user}/>}
            {panel === 'admin' && isAdmin && <><AdminPanel onReviewWinner={id => { const quest = quests.find(item => item.id === id); if (quest) { setSelectedQuest(quest); setPanel('judge'); } }} onModerateReport={async (id, blockTarget) => {
              if (supabase) { const { error } = await supabase.rpc('moderate_report', { p_report_id: id, p_block_target: blockTarget }); if (error) { notify(friendlyServerError(error.message), 'sad'); return; } }
              notify(blockTarget ? 'Report resolved and account blocked.' : 'Report marked reviewed.');
            }} /><AdminPartnersPanel client={supabase}/></>}            {panel && toast && <div className={`toast ${toastPose}`} role="status" aria-live="polite"><Pip pose={toastPose}/>{toast}</div>}
          </section>
        </div>
      )}
      {confetti && <PixelConfetti/>}
      {toast && !panel && <div className={`toast ${toastPose}`} role="status" aria-live="polite"><Pip pose={toastPose}/>{toast}</div>}
      <footer>DROPQUEST · PLAY FREE · MAP © OPENFREEMAP / © OPENSTREETMAP · GEOCODING © PHOTON · <button onClick={() => setPanel('partner')}>FOR BUSINESSES</button> · <a href="/report.html">REPORT</a></footer>
    </main>
  );
}

function MyShopHub({ tab, onTab, client, draft, onDraft, perkValues, onPerkDraft, onPickLocation, onCreate, businesses, onReview, retryableIds, retryingId, publishedQuestId, onRetry, onView }: { tab: 'new' | 'myquests' | 'redeem'; onTab: (tab: 'new' | 'myquests' | 'redeem') => void; client: typeof supabase; draft: QuestDraft; onDraft: (value: Partial<QuestDraft>) => void; perkValues: PartnerPerkDraft; onPerkDraft: (value: Partial<PartnerPerkDraft>) => void; onPickLocation: () => void; onCreate: (event: FormEvent<HTMLFormElement>) => void; businesses: PartnerBusiness[]; onReview: (id: string) => void; retryableIds: string[]; retryingId: string; publishedQuestId: string; onRetry: (id: string) => Promise<void>; onView: (id: string) => void }) {
  return <><div className="eyebrow">PARTNER WORKSPACE</div><h2>My Shop</h2><nav className="shop-tabs" aria-label="My Shop"><button className={tab==='new'?'active':''} onClick={()=>onTab('new')}>New quest</button><button className={tab==='myquests'?'active':''} onClick={()=>onTab('myquests')}>My quests</button><button className={tab==='redeem'?'active':''} onClick={()=>onTab('redeem')}>Redeem</button></nav>{tab==='new'&&<CreatePanel draft={draft} onDraft={onDraft} businesses={businesses} perkValues={perkValues} onPerkDraft={onPerkDraft} onPickLocation={onPickLocation} onSubmit={onCreate}/ >}{tab==='redeem'&&<MyShopPanel client={client}/ >}{tab==='myquests'&&<MyQuestsPanel client={client} onReview={onReview} retryableIds={retryableIds} retryingId={retryingId} publishedQuestId={publishedQuestId} onRetry={onRetry} onView={onView}/>}</>;
}
function Header({ user, hasShop, onPartner, onAccount }: { user: string; hasShop: boolean; onPartner: () => void; onAccount: () => void }) {
  return <header className="top"><div className="brand"><span className="brand-icon">✦</span><span>DROP<span className="orange">QUEST</span></span><small>QUESTS AT REAL SHOPS · PLAY FREE</small></div><div className="title-plate">QUEST CONTROL</div><div className="top-actions"><button className="partner-head-link" onClick={onPartner}>{hasShop ? 'MY SHOP' : 'FOR BUSINESSES'}</button>{user && <button className="coupons-head-link" onClick={onAccount}>MY COUPONS</button>}<button className="avatar" onClick={onAccount}>{user ? user.slice(0, 1).toUpperCase() : '♙'}</button></div></header>;
}

function MapPanel({ mapContainer, quests, search, placeName, hasLocation, backendLoading, backendError, onRetry, pickLocation, onCancelPick, onCreate, onSearchChange, onSearch, onLocate, onSelectPlace }: {
  mapContainer: RefObject<HTMLDivElement | null>; quests: Quest[]; search: string; placeName: string; hasLocation: boolean;
  backendLoading: boolean; backendError: string; onRetry: () => void;
  pickLocation: boolean; onCancelPick: () => void; onCreate: () => void; onSearchChange: (value: string) => void; onSearch: () => void; onLocate: () => void;
  onSelectPlace: (point: [number, number], label: string) => void;
}) {
  const [suggestions, setSuggestions] = useState<Array<{ label: string; point: [number, number] }>>([]);
  const [muted, setMuted] = useState('');
  useEffect(() => { const query = search.trim(); if (query.length < 2 || query === muted) { setSuggestions([]); return; } let active = true; const timer = window.setTimeout(async () => { try { const url = new URL('https://photon.komoot.io/api/'); url.searchParams.set('q', query); url.searchParams.set('limit', '5'); const result = await photon(url); if (active) setSuggestions((result.features || []).flatMap(f => { const point=f.geometry?.coordinates; const label=f.properties ? featureLabel(f.properties) : ''; return point && label ? [{point,label}] : []; })); } catch { if (active) setSuggestions([]); } }, 450); return () => { active=false; window.clearTimeout(timer); }; }, [search, muted]);
  return <div className={`map-wrap ${pickLocation ? 'is-picking' : ''}`}><div className="map" ref={mapContainer}/><div className="map-shade"/><div className="map-hud"><div className="search-stack"><div className="searchbar"><span>⌕</span><input aria-label="Search city or place" placeholder="Search city or place" value={search} onChange={e=>onSearchChange(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();onSearch();}}}/><button onClick={onSearch}>GO</button><button type="button" onClick={onLocate} aria-label="Locate me">⌖</button></div>{suggestions.length>0&&<div className="suggestions">{suggestions.map((item,index)=><button key={`${item.label}-${index}`} onClick={()=>{setMuted(item.label);setSuggestions([]);onSelectPlace(item.point,item.label);}}>{item.label}</button>)}</div>}</div><small className="map-place">{placeName}</small>{!hasLocation && <div className="location-help"><button type="button" className="plain" onClick={onLocate}>TURN ON LOCATION</button><small>Allow location in your browser, or search for a place.</small></div>}</div>{pickLocation&&<div className="pick-banner">TAP THE MAP TO PLACE QUEST PIN <button onClick={onCancelPick}>CANCEL</button></div>}{quests.length===0&&<div className="map-empty"><Pip pose="point"/><div><b>{backendLoading?'Loading quests…':backendError?'Quests are unavailable right now.':'No quests here yet. Host the first one!'}</b>{backendError&&<button className="primary" onClick={onRetry}>TRY AGAIN</button>}{!backendLoading&&!backendError&&<button className="primary" onClick={onCreate}>FOR BUSINESSES</button>}</div></div>}</div>;
}

function QuestBoard({ quests, isAdmin, user, now, center, selectedQuestId, onCreate, onQuest, onTips, onAdmin }: { quests: Quest[]; isAdmin: boolean; user: string; now: number; center: [number, number]; selectedQuestId?: string; onCreate: () => void; onQuest: (quest: Quest) => void; onTips: () => void; onAdmin: () => void }) {
  const visible = quests.filter(quest => quest.status === 'open' || quest.status === 'live');
  const [sheetHeight, setSheetHeight] = useState<'closed' | 'peek' | 'open'>(() => window.matchMedia('(min-width: 901px)').matches ? 'open' : 'closed');
  const expanded = sheetHeight !== 'closed';
  return <aside className={`side quest-sheet ${sheetHeight}`}>
    <div className="quest-sheet-actions"><button className="sheet-toggle" onClick={() => setSheetHeight(value => value === 'closed' ? 'peek' : value === 'peek' ? 'open' : 'closed')} aria-expanded={expanded}><span className="sheet-grip"/><b>{expanded ? 'NEARBY QUESTS' : `⚑ ${visible.length} QUEST${visible.length === 1 ? '' : 'S'} NEARBY`}</b><span>{sheetHeight === 'open' ? 'COLLAPSE −' : sheetHeight === 'peek' ? 'EXPAND ↑' : 'OPEN QUEST LIST ↑'}</span></button></div>
    {expanded && <><div className="quest-list">{visible.map(quest => { const shop = quest.perks?.find(perk => perk.tier === 'winner'); const checkin = quest.perks?.find(perk => perk.tier === 'checkin'); return <article key={quest.id} className={`quest-row ${quest.id === selectedQuestId ? 'selected' : ''}`}><button className="quest-open" onClick={() => onQuest(quest)}><span className={`row-icon ${quest.status}`}>{quest.status === 'open' ? '⚑' : 'ϟ'}</span><span className="row-copy"><small className="quest-type-label">{quest.type}</small><b>{quest.title}</b><small>⌖ {shop?.business_name || quest.place} · {quest.place} · {distanceKm(center, [quest.lng, quest.lat]).toFixed(1)} km</small><small>◷ {countdown(quest, now)} · {quest.playerCount || 0}/{quest.max} joined · minimum {quest.min}</small><small>Winner gets: {shop?.title || quest.reward}{checkin ? ` · Check-in: ${checkin.title}` : ''}</small>{quest.winnersFound !== undefined && <small>{quest.winnersFound}/{quest.winnerLimit || 1} winners · {quest.status === 'live' ? 'Live' : 'Before start'}</small>}</span></button></article>; })}</div><div className="pip-tip"><Pip/><div><b>PIP’S TIP</b><p>Open a quest to see the shop, task and coupon.</p></div><button aria-label="Pip tips" onClick={onTips}>›</button></div><div className="board-foot">{isAdmin && <button className="scout-hq-button" onClick={onAdmin}>SCOUT HQ</button>}</div></>}
  </aside>;
}

function questStatus(quest: Quest, user: string, now = Date.now()) {
  if (quest.status === 'cancelled') return 'CANCELLED';
  if (quest.status === 'ended') return quest.perks?.length && quest.endsAt && quest.endsAt > now ? 'ENDED · WALK-INS OPEN' : 'ENDED';
  if (quest.status === 'live') return (quest.playerCount || 0) >= quest.max ? 'LIVE · FULL' : quest.joined ? 'LIVE · JOINED' : 'LIVE';
  if ((quest.playerCount || 0) >= quest.max) return 'FULL';
  if (quest.joined) return 'JOINED';
  if (quest.startsAt - now < 10 * 60_000) return 'STARTING SOON';
  return 'OPEN';
}

function QuestDetails({ quest, user, userId, now, onJoin, onPlay, onReport, onJudge }: { quest: Quest; user: string; userId: string | null; now: number; onJoin: () => void; onPlay: () => void; onReport: () => void; onJudge: () => void }) {
  const isJoined = Boolean(quest.joined);
  const isHost = Boolean(userId && quest.hostId === userId);
  const canCheckIn = isJoined && quest.startsAt <= now && quest.endsAt !== undefined && quest.endsAt > now && (quest.status === 'live' || quest.status === 'ended' && Boolean(quest.perks?.length));
  const winnerPerk = quest.perks?.find(perk => perk.tier === 'winner');
  const winnerCoupon = winnerPerk?.title || 'Winner coupon';
  const shopName = winnerPerk?.business_name || quest.place;
  const canPlay = quest.endsAt !== undefined && quest.endsAt > now && ['open','live'].includes(quest.status) && (quest.playerCount || 0) < quest.max;
  const canHostPick = quest.kind === 'custom' ? quest.startsAt <= now && (!quest.endsAt || now <= quest.endsAt + 24 * 60 * 60_000) : quest.kind === 'photo' && quest.status === 'ended';
  return <><div className="eyebrow">{quest.type.toUpperCase()} · {quest.status.toUpperCase()}</div><h2>{quest.title}</h2><div className="quest-meta"><b>{shopName}</b><span>{winnerPerk?.business_address || quest.place}</span><span>◷ Starts {quest.start}</span><span>Ends {quest.endsAt ? new Date(quest.endsAt).toLocaleString() : 'At the listed quest time'}</span><span>{quest.playerCount || 0}/{quest.max} joined · minimum {quest.min} · {countdown(quest, now)}</span></div><h3>WHAT TO DO</h3><p>{quest.rules}</p>{quest.winnerRule && <p><b>Judging rule:</b> {quest.winnerRule}</p>}<a className="plain direction-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${quest.lat},${quest.lng}`}>DIRECTIONS ↗</a><div className="reward-banner"><span>{quest.winnerLimit || 1} WINNER{quest.winnerLimit === 1 ? '' : 'S'} GET:</span><b>{winnerCoupon}</b></div>{quest.perks?.filter(perk => perk.tier === 'checkin').map(perk => <p key={perk.tier}><b>Everyone who checks in gets:</b> {perk.title}</p>)}{quest.winnerLimit && quest.winnersFound !== undefined && <p>{quest.winnersFound}/{quest.winnerLimit} winners found</p>}{quest.winnersFound !== undefined && quest.winnerLimit && quest.winnersFound >= quest.winnerLimit && quest.endsAt && quest.endsAt > now && <div className="perk-note">All winners found. Check in and still get the discount.</div>}{quest.hasWinner && <div className="winner-result"><b>WINNER · {quest.winnerName || 'Selected player'}</b><span>{quest.winnerReason}</span></div>}{canCheckIn ? <button className="primary full" onClick={onPlay}>I’M HERE →</button> : <button className="primary full" disabled={isHost || (!isJoined && !canPlay) || isJoined} onClick={isHost ? undefined : isJoined ? onPlay : onJoin}>{isHost ? 'YOUR QUEST' : isJoined ? `JOINED · ${countdown(quest, now)}` : quest.endsAt && quest.endsAt <= now ? 'QUEST ENDED' : quest.status === 'ended' ? 'QUEST ENDED' : 'PLAY FREE →'}</button>}{user && quest.hostId !== userId && <button className="plain report-link" onClick={onReport}>Report this quest</button>}{isHost && canHostPick && !quest.hasWinner && <button className="primary full" onClick={onJudge}>CHOOSE WINNER</button>}</>;
}

type AuthFeedback = { error?: string; message?: string };

function LoginPanel({ backendEnabled, onCreateAccount, onLogIn, onEmailLink }: { backendEnabled: boolean; onCreateAccount: (email: string, password: string) => Promise<AuthFeedback>; onLogIn: (email: string, password: string) => Promise<AuthFeedback>; onEmailLink: (email: string) => Promise<AuthFeedback> }) {
  const [tab, setTab] = useState<'create' | 'login'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const result = tab === 'create' ? await onCreateAccount(email.trim(), password) : await onLogIn(email.trim(), password);
    setBusy(false); setError(result.error || ''); setMessage(result.message || '');
  }
  async function requestLink() {
    setBusy(true); setError(''); setMessage('');
    const result = await onEmailLink(email.trim());
    setBusy(false); setError(result.error || ''); setMessage(result.message || '');
  }
  return <><div className="eyebrow">SCOUT ID</div><h2>Welcome to DropQuest</h2><p>Sign in to play quests and keep your coupons together.</p>
    <div className="auth-tabs" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected={tab === 'create'} className={tab === 'create' ? 'active' : ''} onClick={() => { setTab('create'); setError(''); setMessage(''); }}>Create account</button><button type="button" role="tab" aria-selected={tab === 'login'} className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setError(''); setMessage(''); }}>Log in</button></div>
    {!backendEnabled && <p className="form-error">Sign-in is unavailable until this app is connected to Supabase.</p>}
    <form onSubmit={event => void submit(event)}><label htmlFor="auth-email">Email</label><input id="auth-email" required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com"/><label htmlFor="auth-password">Password · at least 8 characters</label><input id="auth-password" required type="password" minLength={8} autoComplete={tab === 'create' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)}/><button className="primary full" disabled={busy || !backendEnabled}>{busy ? 'PLEASE WAIT…' : tab === 'create' ? 'CREATE ACCOUNT' : 'LOG IN'}</button></form>
    {tab === 'login' && <button type="button" className="email-link-button" disabled={busy || !backendEnabled || !email.trim()} onClick={() => void requestLink()}>Log in with email link</button>}
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="auth-message" role="status">{message}</p>}
    {tab === 'create' && <small className="fine">After account creation, finish your profile with your name and birth date. You must be 18 or older.</small>}
  </>;
}

function ProfileSetupPanel({ defaultName, onSave }: { defaultName: string; onSave: (name: string, birthDate: string) => Promise<string> }) {
  const [name, setName] = useState(defaultName);
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const result = await onSave(name.trim(), birthDate);
    setBusy(false); if (result) setError(result);
  }
  const latestAllowedDate = new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0, 10);
  return <><div className="eyebrow">SCOUT ID · PROFILE</div><h2>Finish your profile</h2><p>We use your birth date to confirm you meet the 18+ requirement. It is not shown publicly.</p><form onSubmit={event => void submit(event)}><label htmlFor="profile-name">Your name</label><input id="profile-name" required minLength={2} maxLength={40} autoComplete="name" value={name} onChange={event => setName(event.target.value)}/><label htmlFor="profile-birth-date">Date of birth · 18+</label><input id="profile-birth-date" required type="date" max={latestAllowedDate} value={birthDate} onChange={event => setBirthDate(event.target.value)}/><button className="primary full" disabled={busy}>{busy ? 'SAVING…' : 'SAVE PROFILE'}</button></form>{error && <p className="form-error" role="alert">{error}</p>}</>;
}

function CreatePanel({ draft, onDraft, businesses, perkValues, onPerkDraft, onPickLocation, onSubmit }: { draft: QuestDraft; onDraft: (value: Partial<QuestDraft>) => void; businesses: PartnerBusiness[]; perkValues: PartnerPerkDraft; onPerkDraft: (value: Partial<PartnerPerkDraft>) => void; onPickLocation: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const treasure = draft.kind === 'treasure';
  const minStart = new Date(Date.now() + 60_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const methods: Array<{ choice: QuestDraft['winnerChoice']; kind: QuestDraft['kind']; label: string; rule: string }> = [
    { choice: 'secret', kind: 'treasure', label: 'First players with the secret code', rule: 'The first players with the secret code win.' },
    { choice: 'best_media', kind: 'photo', label: 'Best photo or video', rule: 'The shop picks the best photo or video using the criteria below.' },
    { choice: 'first_arrive', kind: 'custom', label: 'First to arrive', rule: 'The first player to check in at the shop wins.' },
    { choice: 'shop_game', kind: 'custom', label: 'Game or contest at the shop', rule: 'The shop picks the winner of the game or contest played here.' },
  ];
  function changeMethod(value: QuestDraft['winnerChoice']) {
    if (value === 'own') { onDraft({ winnerChoice: value, winnerRule: '', kind: draft.ownUpload ? 'photo' : 'custom' }); return; }
    const method = methods.find(item => item.choice === value)!;
    onDraft({ winnerChoice: value, kind: method.kind, winnerRule: method.rule });
  }
  return <><div className="eyebrow">MY SHOP · NEW QUEST</div><h2>Create a quest</h2><p>Players always join free. Add both offers before it goes live.</p><form onSubmit={onSubmit}>
    <label>Quest name</label><input required minLength={4} maxLength={100} value={draft.title} onChange={e => onDraft({title:e.target.value})}/>
    <label>Quest type name · 3–40 characters</label><input required minLength={3} maxLength={40} value={draft.type} onChange={e => onDraft({type:e.target.value})}/>
    <label>How are winners chosen?</label><select value={draft.winnerChoice} onChange={e => changeMethod(e.target.value as QuestDraft['winnerChoice'])}><option value="secret">First players with the secret code</option><option value="best_media">Best photo or video</option><option value="first_arrive">First to arrive</option><option value="shop_game">Game or contest at the shop</option><option value="own">Write your own</option></select>
    {draft.winnerChoice === 'own' && <label className="check-choice"><input type="checkbox" checked={draft.ownUpload} onChange={e => onDraft({ ownUpload: e.target.checked, kind: e.target.checked ? 'photo' : 'custom' })}/> Players must upload a photo or video</label>}
    <label>What players must do · 10–3000 characters</label><textarea required minLength={10} maxLength={3000} rows={3} value={draft.rules} onChange={e => onDraft({rules:e.target.value})}/>
    <label>Winner rule · 8–1000 characters</label><textarea required minLength={8} maxLength={1000} rows={3} value={draft.winnerRule} onChange={e => onDraft({winnerRule:e.target.value})}/>
    <div className="two"><div><label>Start</label><input required type="datetime-local" min={minStart} value={draft.start} onChange={e => onDraft({start:e.target.value})}/></div><div><label>End</label><input required type="datetime-local" min={draft.start || minStart} value={draft.end} onChange={e => onDraft({end:e.target.value})}/></div></div>
    <label>Shop / quest location</label><div className="place-picker"><input required value={draft.place} onChange={e => onDraft({place:e.target.value})} placeholder="Shop address or public place"/><button type="button" className="plain" onClick={onPickLocation}>Pick on map</button></div>
    {treasure && <><label>Secret code · at least 4 characters</label><input required minLength={4} maxLength={60} autoComplete="new-password" value={draft.huntCode} onChange={e => onDraft({huntCode:e.target.value})}/></>}
    <label>Number of winners · 1–100</label><input required type="number" min="1" max="100" value={draft.max} onChange={e=>onDraft({max:e.target.value})}/>
    <label>Player limit · 2–500</label><input required type="number" min="2" max="500" value={draft.min} onChange={e=>onDraft({min:e.target.value})}/>
    <label>Coupon validity in days · 1–90</label><input required type="number" min="1" max="90" value={perkValues.winnerDays} onChange={e=>onPerkDraft({winnerDays:e.target.value,checkinDays:e.target.value})}/>
    <label>Winner coupon · title 3–80 characters</label><input required minLength={3} maxLength={80} value={perkValues.winnerTitle} onChange={e => onPerkDraft({winnerTitle:e.target.value})} placeholder="e.g. Free pastry"/><label>Winner coupon terms · up to 500 characters</label><textarea maxLength={500} value={perkValues.winnerTerms} onChange={e=>onPerkDraft({winnerTerms:e.target.value})}/>
    <label>Coupon for everyone who checks in · title 3–80 characters</label><input required minLength={3} maxLength={80} value={perkValues.checkinTitle} onChange={e => onPerkDraft({checkinTitle:e.target.value})} placeholder="e.g. 10% off today"/><label>Check-in coupon terms · up to 500 characters</label><textarea maxLength={500} value={perkValues.checkinTerms} onChange={e=>onPerkDraft({checkinTerms:e.target.value})}/>
    <label>Partner shop</label><select required value={perkValues.businessId || businesses.find(shop => shop.status === 'active')?.id || ''} onChange={e => onPerkDraft({businessId:e.target.value})}><option value="">Choose a shop</option>{businesses.filter(shop=>shop.status==='active').map(shop=><option key={shop.id} value={shop.id}>{shop.name} · {shop.address}</option>)}</select>
    <button className="primary full">Create quest</button></form></>;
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

function ReportPanel({ quest, onCancel, onSubmit }: { quest: Quest; onCancel: () => void; onSubmit: (reason: string) => void }) {
  return <><div className="eyebrow">COMMUNITY SAFETY</div><h2>Report this quest</h2><p>Tell Scout HQ what feels unsafe or misleading. Reports stay private.</p><form onSubmit={event => { event.preventDefault(); onSubmit(String(new FormData(event.currentTarget).get('reason') || '').trim()); }}><label>What happened?</label><textarea name="reason" required minLength={8} maxLength={1000} rows={5} placeholder="Describe the concern and where it happened."/><div className="wizard-actions"><button className="plain" type="button" onClick={onCancel}>CANCEL</button><button className="primary">SEND REPORT</button></div></form><small className="fine">Quest: {quest.title}. For immediate danger, contact local emergency services.</small></>;
}

function JudgePanel({ quest, isAdmin, onPick }: { quest: Quest; isAdmin: boolean; onPick: (userId: string, reason: string) => Promise<boolean> }) {
  const [entries, setEntries] = useState<Array<{ user_id: string; display_name: string; url: string; mime: string; checked_in_order?: number; is_winner?: boolean }>>([]);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    if (!supabase) { setError('Creative winner selection needs a connected Supabase project.'); return; }
    if (quest.kind === 'custom') {
      void supabase.rpc('get_quest_checkins', { p_challenge_id: quest.id }).then(({ data, error: requestError }) => { if (!active) return; if (requestError) setError(friendlyServerError(requestError.message)); else setEntries((data || []).map((row: { user_id: string; display_name: string; checked_in_order: number; is_winner: boolean }) => ({ ...row, url: '', mime: '' }))); });
      return () => { active = false; };
    }
    void supabase.rpc('get_quest_submissions', { p_challenge_id: quest.id }).then(async ({ data, error: requestError }) => {
      if (requestError) { if (active) setError(friendlyServerError(requestError.message)); return; }
      const resolved = await Promise.all((data || []).map(async (row: { user_id: string; display_name: string; object_path: string }) => {
        const { data: signed } = await supabase!.storage.from('quest-submissions').createSignedUrl(row.object_path, 60);
        return { user_id: row.user_id, display_name: row.display_name, url: signed?.signedUrl || '', mime: row.object_path.toLowerCase().match(/\.(mp4|mov)$/)?.[1] ? 'video' : 'image' };
      }));
      if (active) setEntries(resolved);
    });
    return () => { active = false; };
  }, [quest.id, quest.kind]);
  const canPick = quest.kind === 'custom' || quest.endsAt !== undefined && Date.now() >= quest.endsAt;
  return <><div className="eyebrow">{isAdmin ? 'SCOUT HQ · OVERDUE JUDGING' : 'HOST REVIEW · QUEST'}</div><h2>Choose the winning entry</h2><p><b>Announced criteria:</b> {quest.winnerRule || 'First player with the correct code wins.'}</p><p>{quest.winnersFound || 0}/{quest.winnerLimit || 1} winners selected</p>{error && <p className="form-error">{error}</p>}{entries.length > 0 && canPick && <><label className="judge-reason-label">Short reason shown with the winner</label><textarea value={reason} onChange={event => setReason(event.target.value)} minLength={8} maxLength={300} rows={3} placeholder="Explain how the winner met the announced criteria."/><small className="fine">8–300 characters. Hosts cannot win their own quest.</small></>}{entries.map((entry, index) => <article className="submission-card" key={`${entry.user_id}-${index}`}>{entry.url && (entry.mime === 'video' ? <video src={entry.url} controls preload="metadata"/> : <img src={entry.url} alt={`Entry by ${entry.display_name}`}/>)}<b>{entry.display_name}{entry.checked_in_order ? ` · checked in #${entry.checked_in_order}` : ''}</b>{entry.is_winner ? <em>WINNER SELECTED</em> : canPick ? <button className="primary full" disabled={reason.trim().length < 8 || selectedIds.includes(entry.user_id) || (quest.winnersFound || 0) + selectedIds.length >= (quest.winnerLimit || 1)} onClick={async () => { if (await onPick(entry.user_id, reason.trim())) setSelectedIds(current => [...current, entry.user_id]); }}>{selectedIds.includes(entry.user_id) ? 'WINNER SELECTED' : 'SELECT THIS WINNER'}</button> : <small>Winner selection opens after the quest ends.</small>}</article>)}{!entries.length && !error && <p>{quest.kind === 'custom' ? 'No checked-in players yet.' : 'No entries yet.'}</p>}</>;
}

function AlertsPanel({ alerts, quests, enabled, onOpen, onToggleNearby }: { alerts: Array<{ id: string; challenge_id: string | null; kind: string; created_at: string }>; quests: Quest[]; enabled: boolean; onOpen: (alert: { id: string; challenge_id: string | null; kind: string; created_at: string }) => void; onToggleNearby: () => void }) {
  return <><div className="eyebrow">SCOUT MAIL · IN APP</div><h2>Nearby quest alerts</h2><p>Turn on an optional 3 km alert area while DropQuest is open. Location sharing can be turned off here at any time.</p><button className="primary full" onClick={onToggleNearby}>{enabled ? 'TURN OFF NEARBY ALERTS' : 'TURN ON NEARBY ALERTS'}</button>{alerts.length ? alerts.map(alert => <button className="alert-row" key={alert.id} onClick={() => onOpen(alert)}><b>{alert.kind === 'quest_won' ? 'A winner was declared' : alert.kind === 'quest_cancelled' ? 'Quest cancelled' : alert.kind === 'quest_live' ? 'Quest is live' : alert.kind === 'nearby_quest' ? 'A new quest is nearby' : 'Quest update'}</b><span>{quests.find(quest => quest.id === alert.challenge_id)?.title || 'Tap to view quest'}</span><small>{new Date(alert.created_at).toLocaleString()}</small></button>) : <p>No new alerts. You can check the map whenever it suits you.</p>}</>;
}

function BottomNav({ user, hasShop, isAdmin, alertCount, onMap, onCoupons, onAccount, onBusiness, onAlerts, onAdmin }: { user: string; hasShop: boolean; isAdmin: boolean; alertCount: number; onMap: () => void; onCoupons: () => void; onAccount: () => void; onBusiness: () => void; onAlerts: () => void; onAdmin: () => void }) {
  return <nav className="bottom-nav" aria-label="Main navigation"><button onClick={onMap}>⌖<span>MAP</span></button><button onClick={onCoupons}>▣<span>MY COUPONS</span></button><button onClick={onBusiness}>{hasShop ? '▦' : '＋'}<span>{hasShop ? 'MY SHOP' : 'BUSINESSES'}</span></button><button onClick={onAccount}>♙<span>{user ? 'PROFILE' : 'SIGN IN'}</span></button>{user && <button onClick={onAlerts}>♧<span>ALERTS{alertCount ? ` · ${alertCount}` : ''}</span></button>}{isAdmin && <button onClick={onAdmin}>⌘<span>SCOUT HQ</span></button>}</nav>;
}

function AccountPanel({ user, onSignOut }: { user: string; onSignOut: () => void }) { return <><div className="eyebrow">ACCOUNT</div><h2>{user}</h2><p>Your profile is checked for 18+ eligibility by Supabase.</p><button className="primary full" onClick={onSignOut}>SIGN OUT</button></>; }

function AdminPanel({ onModerateReport, onReviewWinner }: { onModerateReport: (id: string, blockTarget: boolean) => void; onReviewWinner: (id: string) => void }) {
  const [reports, setReports] = useState<Array<{ id: string; reporter_name: string; challenge_title: string | null; target_name: string | null; reason: string }>>([]);
  const [winnerCases, setWinnerCases] = useState<Array<{ id: string; title: string; place_label: string; ends_at: string; winner_rule: string; submission_count: number }>>([]);
  const [reportError, setReportError] = useState('');
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void Promise.all([supabase.rpc('pending_reports'), supabase.rpc('admin_winner_decisions')]).then(([reportResult, winnerResult]) => {
      if (!active) return;
      setReports((reportResult.data || []) as typeof reports);
      setWinnerCases((winnerResult.data || []) as typeof winnerCases);
      const errorMessage = reportResult.error?.message || winnerResult.error?.message;
      setReportError(errorMessage ? friendlyServerError(errorMessage) : '');
    });
    return () => { active = false; };
  }, []);
  return <><div className="eyebrow">SCOUT HQ</div><h2>Admin</h2><h3>Overdue winners</h3>{winnerCases.length ? winnerCases.map(item => <div className="approval" key={item.id}><b>{item.title}</b><small>{item.place_label} · ended {new Date(item.ends_at).toLocaleString()}</small><p>{item.winner_rule} · {item.submission_count} eligible players</p><button className="primary" onClick={() => onReviewWinner(item.id)}>Review winner</button></div>) : <p>No overdue winners.</p>}<h3>Reports</h3>{reportError && <p className="form-error">{reportError}</p>}{reports.length ? reports.map(report => <div className="approval" key={report.id}><b>{report.challenge_title || 'Account report'}</b><small>From {report.reporter_name} · Target {report.target_name || 'quest'}</small><p>{report.reason}</p><button className="plain" onClick={() => onModerateReport(report.id, false)}>Mark reviewed</button>{report.target_name && <button className="primary" onClick={() => onModerateReport(report.id, true)}>Block target</button>}</div>) : !reportError && <p>No reports to review.</p>}</>;
}
createRoot(document.getElementById('root')!).render(<App/>);
