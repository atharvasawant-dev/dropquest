import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export type PartnerBusiness = { id: string; name: string; address: string; status: string };
export type QuestPerk = { challenge_id: string; business_name: string; business_address: string; tier: 'checkin' | 'winner'; title: string; terms: string; max_claims: number; claimed: number; valid_days: number };
export type HostQuest = { id: string; title: string; kind: string; type_label?: string; winner_limit?: number; winners_found?: number; status: string; place_label: string; starts_at: string; ends_at: string; min_players: number; player_count: number; has_perks: boolean };
export type Coupon = { code: string; status: 'issued' | 'redeemed' | 'expired'; tier: 'checkin' | 'winner'; title: string; terms: string; business_name: string; business_address: string; quest_title: string; issued_at: string; expires_at: string; redeemed_at: string | null };

export function friendlyPerkError(value: string | undefined, fallback = 'That request could not be completed. Please try again.') {
  const message = (value || '').trim();
  const lower = message.toLowerCase();
  if (lower.includes('already with us')) return 'Your partner request is already in our review queue.';
  if (lower.includes('sign in once first') || lower.includes('no completed profile')) return 'That staff member needs to sign in and finish a profile before you can add them.';
  if (lower.includes('partner access')) return 'This shop is not linked to your account.';
  if (lower.includes('partner account is paused')) return 'This partner account is paused. Ask an admin for help.';
  if (lower.includes('code already used')) return 'This coupon was already redeemed.';
  if (lower.includes('code not found or expired')) return 'This coupon code is invalid or expired. Ask the customer to refresh the code.';
  if (lower.includes('coupon not found')) return 'No coupon was found for this account. Please refresh your coupons and try again.';
  if (lower.includes('code expired')) return 'This coupon has expired.';
  if (lower.includes('code not found')) return 'That code was not found for this shop. Check it and try again.';
  if (lower.includes('admin access required')) return 'This action is available to an approved Scout HQ admin only.';
  if (lower.includes('failed to fetch') || lower.includes('network request failed')) return 'Could not reach the server. Check your connection and try again.';
  if (!message || lower.includes('internal server error')) return fallback;
  return message.replace(/^error:\s*/i, '').replace(/\s*\(code\s+[\w]+\)\s*$/i, '');
}

export function PartnerRequestPanel({ client, signedIn, onSignIn }: { client: SupabaseClient | null; signedIn: boolean; onSignIn: () => void }) {
  const [form, setForm] = useState({ business_name: '', contact_name: '', contact: '', city: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (!signedIn) { onSignIn(); return; }
    if (!client) { setError('Partner requests need a connected Supabase project.'); return; }
    setLoading(true);
    const { error: requestError } = await client.rpc('submit_partner_request', { p_business_name: form.business_name.trim(), p_contact_name: form.contact_name.trim(), p_contact: form.contact.trim(), p_city: form.city.trim(), p_message: form.message.trim() });
    setLoading(false);
    if (requestError) setError(friendlyPerkError(requestError.message)); else setDone(true);
  }
  return <><div className="eyebrow">PARTNER WITH DROPQUEST</div><h2>Bring more people to your place</h2><p>Players always join free. Share a little about your business and Scout HQ will review your request.</p>{!signedIn ? <><p className="perk-note">Sign in before sending a partner request.</p><button className="primary full" onClick={onSignIn}>SIGN IN TO CONTINUE</button></> : done ? <div className="perk-success"><b>Request sent</b><p>Thanks. Your request is waiting for Scout HQ review.</p></div> : <form onSubmit={submit}><label>Business name</label><input required minLength={2} maxLength={80} value={form.business_name} onChange={e => setForm({ ...form, business_name: e.target.value })}/><label>Your name</label><input required minLength={2} maxLength={60} value={form.contact_name} onChange={e => setForm({ ...form, contact_name: e.target.value })}/><label>Email or phone</label><input required minLength={6} maxLength={120} value={form.contact} onChange={e => setForm({ ...form, contact: e.target.value })}/><label>City</label><input required minLength={2} maxLength={60} value={form.city} onChange={e => setForm({ ...form, city: e.target.value })}/><label>How would you like to take part? (optional)</label><textarea maxLength={500} rows={3} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })}/>{error && <p className="form-error">{error}</p>}<button className="primary full" disabled={loading}>{loading ? 'SENDING…' : 'SEND PARTNER REQUEST'}</button></form>}</>;
}

export function PartnerPerkFields({ businesses, values, onChange }: { businesses: PartnerBusiness[]; values: { businessId: string; checkinTitle: string; checkinTerms: string; checkinClaims: string; checkinDays: string; winnerTitle: string; winnerTerms: string; winnerClaims: string; winnerDays: string }; onChange: (next: Partial<typeof values>) => void }) {
  const active = businesses.filter(item => item.status === 'active');
  if (!active.length) return null;
  const fields = (tier: 'checkin' | 'winner', label: string) => <fieldset className="perk-fieldset"><legend>{label}</legend><label>Perk title · 3–80 characters</label><input minLength={3} maxLength={80} value={tier === 'checkin' ? values.checkinTitle : values.winnerTitle} onChange={e => onChange(tier === 'checkin' ? { checkinTitle: e.target.value } : { winnerTitle: e.target.value })}/><label>Terms · up to 500 characters</label><textarea maxLength={500} rows={2} value={tier === 'checkin' ? values.checkinTerms : values.winnerTerms} onChange={e => onChange(tier === 'checkin' ? { checkinTerms: e.target.value } : { winnerTerms: e.target.value })}/><div className="two"><div><label>Coupon limit · 1–1000</label><input type="number" min="1" max="1000" value={tier === 'checkin' ? values.checkinClaims : values.winnerClaims} onChange={e => onChange(tier === 'checkin' ? { checkinClaims: e.target.value } : { winnerClaims: e.target.value })}/></div><div><label>Valid days · 1–90</label><input type="number" min="1" max="90" value={tier === 'checkin' ? values.checkinDays : values.winnerDays} onChange={e => onChange(tier === 'checkin' ? { checkinDays: e.target.value } : { winnerDays: e.target.value })}/></div></div></fieldset>;
  return <section className="perk-fields"><h3>PARTNER PERKS · OPTIONAL</h3><p>Players never pay. Perks are issued as one-time coupons after a verified check-in or win.</p><label>Partner shop</label><select value={values.businessId} onChange={e => onChange({ businessId: e.target.value })}><option value="">Choose a shop</option>{active.map(shop => <option key={shop.id} value={shop.id}>{shop.name} · {shop.address}</option>)}</select>{values.businessId && <>{fields('checkin', 'EVERYONE WHO CHECKS IN')}{fields('winner', 'WINNER')}</>}</section>;
}

export function MyQuestsPanel({ client, onReview, retryableIds = [], retryingId = '', publishedQuestId = '', onRetry, onView }: { client: SupabaseClient | null; onReview?: (id: string) => void; retryableIds?: string[]; retryingId?: string; publishedQuestId?: string; onRetry?: (id: string) => Promise<void>; onView?: (id: string) => void }) {
  const [rows, setRows] = useState<HostQuest[]>([]);
  const [perks, setPerks] = useState<QuestPerk[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function load() {
    if (!client) { setError('My quests needs a connected Supabase project.'); setLoading(false); return; }
    setLoading(true); setError('');
    const { data, error: loadError } = await client.rpc('my_hosted_quests');
    if (loadError) { setError(friendlyPerkError(loadError.message)); setLoading(false); return; }
    const quests = (data || []) as HostQuest[];
    setRows(quests);
    const ids = quests.map(quest => quest.id);
    if (ids.length) {
      const result = await client.rpc('get_quest_perks', { p_challenge_ids: ids });
      setPerks(result.error ? [] : (result.data || []) as QuestPerk[]);
    } else setPerks([]);
    setLoading(false);
  }
  useEffect(() => { void load(); }, [client]);
  const statusLabel = (status: string) => status === 'live' ? 'Live' : status === 'ended' || status === 'cancelled' ? 'Ended' : status === 'pending' ? 'Not published yet' : 'Starts soon';
  return <><div className="eyebrow">MY SHOP</div><h2>My quests</h2>{error && <p className="form-error" role="alert">{error}</p>}{loading ? <p>Loading quests…</p> : rows.length ? <div className="host-quest-list">{rows.map(quest => {
    const offers = perks.filter(perk => perk.challenge_id === quest.id);
    const winner = offers.find(perk => perk.tier === 'winner');
    const checkin = offers.find(perk => perk.tier === 'checkin');
    const retryable = quest.status === 'pending' && retryableIds.includes(quest.id);
    const canReview = (quest.kind === 'custom' && ['live', 'ended'].includes(quest.status) || quest.kind === 'photo' && quest.status === 'ended') && (quest.winners_found || 0) < (quest.winner_limit || 1);
    return <article className="host-quest-card" key={quest.id}><div className="host-quest-heading"><b>{quest.title}</b><span className={`host-quest-status ${quest.status}`}>{statusLabel(quest.status)}</span></div><small>{new Date(quest.starts_at).toLocaleString()} · {quest.player_count} players joined</small><p><b>Winner:</b> {winner?.title || (quest.status === 'pending' ? 'Coupon not saved' : 'No coupon')}</p><p><b>Everyone:</b> {checkin?.title || (quest.status === 'pending' ? 'Coupon not saved' : 'No coupon')}</p>{quest.id === publishedQuestId && <div className="published-quest-note"><b>Your quest is on the map.</b><button className="plain" onClick={() => onView?.(quest.id)}>View quest</button></div>}{quest.status === 'pending' && <><p className="not-published">This quest is not published yet.</p>{retryable && <button className="primary full" disabled={retryingId === quest.id} onClick={async () => { await onRetry?.(quest.id); await load(); }}>{retryingId === quest.id ? 'Saving coupons…' : 'Retry coupons'}</button>}</>}{canReview && <button className="plain" onClick={() => onReview?.(quest.id)}>Choose winner</button>}</article>;
  })}</div> : <div className="empty"><p>You haven’t created a quest yet.</p></div>}</>;
}
export function MyCouponsPanel({ client, quests = [], displayName = '' }: { client: SupabaseClient | null; quests?: Array<{ id: string; title: string; joined?: boolean; perks?: QuestPerk[] }>; displayName?: string }) {
  const [rows, setRows] = useState<Coupon[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [redeem, setRedeem] = useState<Record<string, { code: string; expiresAt: string }>>({}); const [now, setNow] = useState(Date.now()); const [busy, setBusy] = useState('');
  async function load() { if (!client) { setError('Coupons need a connected Supabase project.'); setLoading(false); return; } setLoading(true); setError(''); const { data, error: requestError } = await client.rpc('my_coupons'); if (requestError) setError(friendlyPerkError(requestError.message)); else setRows((data || []) as Coupon[]); setLoading(false); }
  useEffect(() => { void load(); }, [client]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  async function reveal(coupon: Coupon) { if (!client) return; setBusy(coupon.code); setError(''); const { data, error: requestError } = await client.rpc('get_redeem_code', { p_code: coupon.code }); setBusy(''); if (requestError) { setError(friendlyPerkError(requestError.message)); return; } setRedeem(current => ({ ...current, [coupon.code]: { code: String(data?.redeem_code || ''), expiresAt: String(data?.expires_at || '') } })); }
  const activeOffers = quests.filter(q => q.joined).flatMap(q => (q.perks || []).map(perk => ({ quest: q, perk }))).filter(({ perk }) => !rows.some(row => row.quest_title === (quests.find(q => q.id === perk.challenge_id)?.title || '') && row.tier === perk.tier));
  return <><div className="eyebrow">YOUR SHOP PERKS</div><h2>My Coupons</h2>{error && <p className="form-error" role="alert">{error}</p>}{loading ? <p>Loading your coupons…</p> : <>
    {activeOffers.map(({ quest, perk }) => <article className="coupon-card locked-coupon" key={`${quest.id}-${perk.tier}`}><small>{perk.business_name} · {perk.tier === 'checkin' ? 'CHECK-IN OFFER' : 'WINNER OFFER'}</small><strong>{perk.title}</strong><p>{perk.terms}</p><span>Quest: {quest.title}</span><b>Locked: reach the shop to unlock</b></article>)}
    {rows.map((coupon, i) => { const live = redeem[coupon.code]; const expired = !live || new Date(live.expiresAt).getTime() <= now; const seconds = live ? Math.max(0, Math.ceil((new Date(live.expiresAt).getTime() - now) / 1000)) : 0; return <article className="coupon-card" key={`${coupon.code}-${i}`}><small>{coupon.business_name} · {coupon.tier === 'checkin' ? 'CHECK-IN PERK' : 'WINNER PERK'}</small><strong>{coupon.title}</strong><p>{coupon.terms || 'Show the one-time code at the partner shop.'}</p><span>{coupon.business_address}</span><span>Quest: {coupon.quest_title}</span><span>Expires {new Date(coupon.expires_at).toLocaleDateString()}</span>{coupon.status === 'issued' ? <>{live && !expired && <div className="live-redeem-code"><small>{displayName || 'Player'} · Use at counter</small><b aria-label="Temporary redeem code">{live.code}</b><span>Expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span></div>}{expired && <button className="primary full" disabled={busy === coupon.code} onClick={() => void reveal(coupon)}>{busy === coupon.code ? 'GETTING CODE…' : live ? 'NEW CODE' : 'USE AT COUNTER'}</button>}</> : <em>{coupon.status.toUpperCase()}</em>}</article>; })}
    {!rows.length && !activeOffers.length && <div className="empty"><p>No coupons yet. Join a quest to see its offers.</p></div>}
  </>}</>;
}

export function MyShopPanel({ client }: { client: SupabaseClient | null }) {
  const [shops, setShops] = useState<PartnerBusiness[]>([]); const [shopId, setShopId] = useState(''); const [code, setCode] = useState(''); const [month, setMonth] = useState(localMonth()); const [report, setReport] = useState<Array<{ challenge_id: string; quest_title: string; issued: number; redeemed: number; visits: number }>>([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [checked, setChecked] = useState<{ player_name: string; title: string; terms: string; quest_title: string } | null>(null);
  useEffect(() => { let active = true; if (!client) { setLoading(false); setError('My Shop needs a connected Supabase project.'); return; } void client.rpc('my_businesses').then(({ data, error: requestError }) => { if (!active) return; if (requestError) setError(friendlyPerkError(requestError.message)); else { const list = (data || []) as PartnerBusiness[]; setShops(list); setShopId(list[0]?.id || ''); } setLoading(false); }); return () => { active = false; }; }, [client]);
  const range = monthRange(month);
  useEffect(() => { let active = true; if (!client || !shopId) return; void client.rpc('business_report', { p_business_id: shopId, p_from: range.from, p_to: range.to }).then(({ data, error: requestError }) => { if (!active) return; if (requestError) setError(friendlyPerkError(requestError.message)); else setReport((data || []) as typeof report); }); return () => { active = false; }; }, [client, shopId, range.from, range.to]);
  async function check(event: FormEvent) { event.preventDefault(); if (!client) return; setError(''); setSuccess(''); setChecked(null); setBusy(true); const { data, error: checkError } = await client.rpc('check_coupon', { p_code: code.trim().toUpperCase() }); setBusy(false); if (checkError) setError(friendlyPerkError(checkError.message)); else setChecked(data as typeof checked); }
  async function redeem() { if (!client || !checked) return; setError(''); setSuccess(''); setBusy(true); const { data, error: redeemError } = await client.rpc('redeem_coupon', { p_code: code.trim().toUpperCase() }); setBusy(false); if (redeemError) setError(friendlyPerkError(redeemError.message)); else { setSuccess(`${data?.player_name || checked.player_name} · ${data?.title || checked.title} redeemed`); setCode(''); setChecked(null); } }
  if (loading) return <><div className="eyebrow">PARTNER SHOP</div><h2>My Shop</h2><p>Loading shop access…</p></>;
  if (!shops.length) return <><div className="eyebrow">PARTNER SHOP</div><h2>My Shop</h2>{error ? <p className="form-error">{error}</p> : <p>Your account does not have access to a partner shop.</p>}</>;
  return <><div className="eyebrow">PARTNER SHOP</div><h2>My Shop</h2><label>Shop</label><select value={shopId} onChange={e => setShopId(e.target.value)}>{shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name} · {shop.status}</option>)}</select>{shops.find(s => s.id === shopId)?.status === 'paused' && <p className="form-error">This shop is paused. New coupons cannot be redeemed.</p>}<section className="shop-redeem"><h3>REDEEM A COUPON</h3><form onSubmit={check}><input className="redeem-code" aria-label="One-time coupon code" autoCapitalize="characters" placeholder="ENTER CODE" minLength={4} value={code} onChange={e => { setCode(e.target.value.toUpperCase()); setChecked(null); }}/><button className="primary full" disabled={busy || !code.trim()}>{busy ? 'CHECKING…' : 'CHECK CODE'}</button></form>{checked && <article className="perk-card coupon-check"><b>{checked.player_name}</b><strong>{checked.title}</strong><p>{checked.terms}</p><small>{checked.quest_title}</small><button className="primary full" disabled={busy} onClick={() => void redeem()}>{busy ? 'REDEEMING…' : 'CONFIRM REDEMPTION'}</button></article>}{error && <p className="form-error" role="alert">{error}</p>}{success && <p className="perk-success" role="status">✓ {success}</p>}</section><section className="business-report"><h3>VERIFIED VISITS</h3><label>Month</label><input type="month" value={month} onChange={e => setMonth(e.target.value)}/>{report.length ? report.map(item => <article className="perk-card" key={item.challenge_id}><b>{item.quest_title}</b><small>{item.visits} visits · {item.redeemed} coupons redeemed · {item.issued} issued</small></article>) : <p>No coupon activity for this month yet.</p>}</section></>;
}
export function AdminPartnersPanel({ client }: { client: SupabaseClient | null }) {
  const [requests, setRequests] = useState<Array<{ id: string; business_name: string; contact_name: string; contact: string; city: string; message: string; account_email: string; created_at: string }>>([]); const [businesses, setBusinesses] = useState<Array<{ id: string; name: string; category: string; address: string; contact: string; status: string; member_emails: string[]; redeemed_total: number }>>([]); const [billing, setBilling] = useState<Array<{ business_id: string; business_name: string; redeemed: number; visits: number }>>([]); const [month, setMonth] = useState(localMonth()); const [form, setForm] = useState({ name: '', category: 'shop', address: '', contact: '' }); const [staff, setStaff] = useState<Record<string, string>>({}); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function load() { if (!client) { setLoading(false); setError('Partner administration needs a connected Supabase project.'); return; } setLoading(true); const [req, shops] = await Promise.all([client.rpc('admin_partner_requests'), client.rpc('admin_list_businesses')]); if (req.error) setError(friendlyPerkError(req.error.message)); else setRequests((req.data || []) as typeof requests); if (shops.error) setError(friendlyPerkError(shops.error.message)); else setBusinesses((shops.data || []) as typeof businesses); setLoading(false); }
  useEffect(() => { void load(); }, [client]);
  const range = monthRange(month);
  useEffect(() => { let active = true; if (!client) return; void client.rpc('admin_billing_report', { p_from: range.from, p_to: range.to }).then(({ data, error: requestError }) => { if (!active) return; if (requestError) setError(friendlyPerkError(requestError.message)); else setBilling((data || []) as typeof billing); }); return () => { active = false; }; }, [client, range.from, range.to]);
  async function act(action: () => PromiseLike<{ error: { message: string } | null }>, fallback: string) { setBusy(true); setError(''); const result = await action(); setBusy(false); if (result.error) setError(friendlyPerkError(result.error.message, fallback)); else await load(); }
  async function create(event: FormEvent) { event.preventDefault(); if (!client) return; setBusy(true); setError(''); const { error: requestError } = await client.rpc('admin_create_business', { p_name: form.name.trim(), p_category: form.category.trim(), p_address: form.address.trim(), p_contact: form.contact.trim() }); setBusy(false); if (requestError) setError(friendlyPerkError(requestError.message)); else { setForm({ name: '', category: 'shop', address: '', contact: '' }); await load(); } }
  if (loading) return <section className="partner-admin"><h3>PARTNER BUSINESSES</h3><p>Loading partner requests…</p></section>;
  return <section className="partner-admin"><h3>PARTNER REQUESTS & SHOPS</h3>{error && <p className="form-error">{error}</p>}<h3>REQUESTS</h3>{requests.length ? requests.map(item => <article className="perk-card" key={item.id}><b>{item.business_name} · {item.city}</b><small>{item.contact_name} · {item.contact} · account {item.account_email}</small>{item.message && <p>{item.message}</p>}<button className="plain" disabled={busy} onClick={() => void act(() => client!.rpc('admin_close_partner_request', { p_request_id: item.id }), 'Could not close this request.')}>CLOSE REQUEST</button></article>) : <p>No open partner requests.</p>}<h3>CREATE A BUSINESS</h3><form onSubmit={create}><label>Business name</label><input required minLength={2} maxLength={80} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/><label>Category</label><input required minLength={2} maxLength={40} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}/><label>Address</label><input maxLength={200} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })}/><label>Contact</label><input maxLength={120} value={form.contact} onChange={e => setForm({ ...form, contact: e.target.value })}/><button className="primary full" disabled={busy}>{busy ? 'SAVING…' : 'CREATE BUSINESS'}</button></form><h3>BUSINESSES & STAFF</h3>{businesses.length ? businesses.map(shop => <article className="perk-card" key={shop.id}><b>{shop.name} · {shop.status}</b><small>{shop.category} · {shop.address} · redeemed {shop.redeemed_total}</small><p>{shop.member_emails?.length ? shop.member_emails.join(', ') : 'No staff members assigned.'}</p><form onSubmit={e => { e.preventDefault(); void act(() => client!.rpc('admin_set_business_member', { p_business_id: shop.id, p_email: staff[shop.id] || '', p_member: true }), 'Could not add staff.'); }}><input required type="email" placeholder="Staff email (must have signed in once)" value={staff[shop.id] || ''} onChange={e => setStaff({ ...staff, [shop.id]: e.target.value })}/><button className="plain" disabled={busy}>ADD STAFF</button></form>{shop.member_emails?.map(email => <button className="plain" key={email} disabled={busy} onClick={() => void act(() => client!.rpc('admin_set_business_member', { p_business_id: shop.id, p_email: email, p_member: false }), 'Could not remove staff.')}>REMOVE {email}</button>)}<button className="primary" disabled={busy} onClick={() => void act(() => client!.rpc('admin_set_business_status', { p_business_id: shop.id, p_status: shop.status === 'active' ? 'paused' : 'active' }), 'Could not update business status.')}>{shop.status === 'active' ? 'PAUSE SHOP' : 'REACTIVATE SHOP'}</button></article>) : <p>No partner businesses yet.</p>}<h3>MONTHLY BILLING REPORT</h3><label>Month</label><input type="month" value={month} onChange={e => setMonth(e.target.value)}/>{billing.length ? billing.map(item => <article className="perk-card" key={item.business_id}><b>{item.business_name}</b><small>Redeemed coupons {item.redeemed} · verified visits {item.visits}</small></article>) : <p>No partner activity for this month yet.</p>}</section>;
}

export function QuestPerkList({ perks }: { perks: QuestPerk[] }) { return perks.length ? <section className="quest-perks"><h3>PARTNER PERKS</h3>{perks.map(perk => <article key={perk.tier}><b>{perk.business_name} · {perk.tier === 'checkin' ? 'EVERYONE WHO CHECKS IN' : 'WINNER'}</b><strong>{perk.title}</strong><span>{Math.max(0, perk.max_claims - perk.claimed)} left · valid {perk.valid_days} days</span>{perk.terms && <small>{perk.terms}</small>}<address>{perk.business_address}</address></article>)}</section> : null; }

export function QuestPosterPanel({ title, place, questId }: { title: string; place: string; questId: string }) {
  const qr = useRef<HTMLDivElement>(null); const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const link = `${window.location.origin}/?quest=${encodeURIComponent(questId)}`;
  useEffect(() => {
    let active = true;
    const generate = () => {
      const QR = (window as Window & { QRCode?: new (element: HTMLElement, options: { text: string; width: number; height: number; correctLevel: number }) => unknown }).QRCode;
      if (!QR || !qr.current) return false;
      qr.current.replaceChildren(); new QR(qr.current, { text: link, width: 220, height: 220, correctLevel: 1 });
      if (active) setState('ready'); return true;
    };
    if (generate()) return () => { active = false; };
    const existing = document.querySelector<HTMLScriptElement>('script[data-dq-qr]');
    const script = existing || document.createElement('script');
    if (!existing) { script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; script.async = true; script.dataset.dqQr = 'true'; document.head.appendChild(script); }
    const loaded = () => { if (!generate() && active) setState('error'); };
    const failed = () => { if (active) setState('error'); };
    script.addEventListener('load', loaded, { once: true }); script.addEventListener('error', failed, { once: true });
    return () => { active = false; script.removeEventListener('load', loaded); script.removeEventListener('error', failed); };
  }, [link]);
  return <><div className="eyebrow">QUEST POSTER</div><h2>{title}</h2><p>{place}</p><article className="print-poster"><h2>DROPQUEST</h2><h3>{title}</h3><p>Join free · Scan to open this quest</p><div ref={qr} className="poster-qr" aria-label="Quest link QR code"/>{state === 'loading' && <small>Preparing QR code…</small>}{state === 'error' && <p className="form-error">QR code library could not load. Check internet access, then reopen this poster. The quest link is {link}</p>}<p>{link}</p></article><button className="primary full" disabled={state !== 'ready'} onClick={() => { document.body.classList.add('printing-quest-poster'); window.addEventListener('afterprint', () => document.body.classList.remove('printing-quest-poster'), { once: true }); window.print(); }}>PRINT POSTER</button><small className="fine">The QR code is generated in your browser and opens this quest link.</small></>;
}

export function getMonthRange(month: string) { return monthRange(month); }
function localMonth() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; }
function monthRange(month: string) { const [year = new Date().getFullYear(), index = new Date().getMonth()] = month.split('-').map(Number); const from = new Date(year, index - 1, 1); const to = new Date(year, index, 1); return { from: from.toISOString(), to: to.toISOString() }; }
