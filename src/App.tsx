import { useEffect, useState } from 'react';
import { useStore } from './store';
import { CollectionView, Hero } from './components/Collection';
import { Detail } from './components/Detail';
import { ScanFlow, type ScanInit } from './components/ScanFlow';
import { MapView } from './components/MapView';
import { StatsView } from './components/StatsView';
import { FreundeView } from './components/FreundeView';
import { Profile } from './components/Profile';
import { Icon, Modal, type IconName } from './components/ui';
import { HopLogo } from './components/art';
import { isArtifact } from './services/platform';
import { useAccount } from './services/account';
import { kiFrageOffen } from './services/analysis';
import { KiPrompt } from './components/KiPrompt';
import { Datenschutz } from './components/Datenschutz';
import { KontoPrompt, kontoFrageOffen } from './components/KontoPrompt';
import { useProfilbild } from './services/avatar';

type Tab = 'sammlung' | 'weltkarte' | 'freunde' | 'favoriten' | 'statistik';
const TABS: Tab[] = ['sammlung', 'weltkarte', 'freunde', 'favoriten', 'statistik'];
const readHash = (): Tab => { const h = location.hash.replace('#', '') as Tab; return TABS.includes(h) ? h : 'sammlung'; };

const NAV: { t: Tab; label: string; icon: IconName }[] = [
  { t: 'sammlung', label: 'Sammlung', icon: 'book' }, { t: 'weltkarte', label: 'Weltkarte', icon: 'map' },
  { t: 'freunde', label: 'Freunde', icon: 'users' },
  { t: 'favoriten', label: 'Favoriten', icon: 'heart' }, { t: 'statistik', label: 'Statistik', icon: 'chart' },
];

export default function App() {
  const s = useStore();
  const account = useAccount();
  const profilbild = useProfilbild();
  const [tab, setTab] = useState<Tab>(readHash);
  const [detail, setDetail] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanInit | null>(null);
  const [profile, setProfile] = useState(() => location.hash === '#profil');
  const [ds, setDs] = useState(() => location.hash === '#datenschutz');
  useEffect(() => { const f = () => { if (location.hash === '#datenschutz') { setDs(true); return; } if (location.hash === '#profil') setProfile(true); else { setProfile(false); setTab(readHash()); } }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const go = (t: Tab) => { setTab(t); try { history.replaceState(null, '', '#' + t); } catch { location.hash = t; } window.scrollTo(0, 0); };
  // Scannen führt immer in deine eigene Sammlung – die Beispielansicht wird dafür verlassen.
  const [kiFrage, setKiFrage] = useState<ScanInit | null>(null);
  const [kiFokus, setKiFokus] = useState(false);
  // Beim Öffnen einmal fragen, ob ein Konto angelegt werden soll (bis angemeldet oder abgelehnt).
  const [kontoFrage, setKontoFrage] = useState(false);
  useEffect(() => { if (s.ready && !s.session && !profile && location.hash !== '#profil' && location.hash !== '#datenschutz' && kontoFrageOffen()) setKontoFrage(true); }, [s.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const openScan = (init: ScanInit) => { if (s.sampleMode) s.setSampleMode(false); setScan(init); };
  // Beim ersten Hinzufügen eines Biers einmal fragen, ob eine KI hinterlegt werden soll.
  const startScan = (init: ScanInit = {}) => { if (!init.draft && kiFrageOffen()) setKiFrage(init); else openScan(init); };

  const titles: Record<Tab, string> = { sammlung: 'Mein Bierpass', weltkarte: 'Meine Weltkarte', freunde: 'Meine Freunde', favoriten: 'Meine Favoriten', statistik: 'Meine Statistik' };

  return (
    <>
      <a className="skip" href="#main">Zum Inhalt</a>
      <header id="bar">
        <div className="wrap topnav">
          <button type="button" className="logo" onClick={() => go('sammlung')} aria-label="Malzatlas"><HopLogo /> Malzatlas</button>
          <nav aria-label="Hauptnavigation">
            {NAV.map((n) => <button key={n.t} type="button" aria-current={tab === n.t ? 'page' : undefined} onClick={() => go(n.t)}><Icon name={n.icon} size={19} />{n.label}</button>)}
          </nav>
          <div className="actions">
            <button type="button" className="scan" onClick={() => startScan()}><Icon name="scan" size={19} />Bier scannen</button>
            <button type="button" className="avatar" aria-label={account?.name ? `Mein Bierpass und Daten (angemeldet als ${account.name})` : 'Mein Bierpass und Daten'} title={account?.name || undefined} onClick={() => setProfile(true)}>{profilbild.url ? <img className="avatarimg" src={profilbild.url} alt="" /> : account?.initials ? <span className="initials">{account.initials}</span> : <Icon name="user" size={19} />}</button>
          </div>
        </div>
      </header>
      <main id="main">
        {s.loadError && <p className="wrap warn" role="alert">{s.loadError}</p>}
        {tab !== 'weltkarte' && <Hero title={titles[tab]} />}
        {!s.ready ? <p className="wrap note pad" aria-live="polite">Bierpass wird geladen …</p> : (
          <>
            {tab === 'sammlung' && <CollectionView onOpen={setDetail} onScan={() => startScan()} onOpenDraft={(d) => startScan({ draft: d })} />}
            {tab === 'favoriten' && <CollectionView key="fav" favoritesOnly onOpen={setDetail} onScan={() => startScan()} onOpenDraft={(d) => startScan({ draft: d })} />}
            {tab === 'weltkarte' && <MapView onOpen={setDetail} title={titles.weltkarte} />}
            {tab === 'statistik' && <StatsView onOpen={setDetail} />}
            {tab === 'freunde' && <FreundeView />}
          </>
        )}
        {isArtifact && <p className="wrap note center pad">Claude-Vorschau: Fotos und Verkostungen liegen privat in deinem Claude-Konto. Für Kamera, Standort und Startbildschirm nutze die Webapp.</p>}
      </main>
      <nav id="mobile" aria-label="Hauptnavigation mobil">
        {NAV.slice(0, 2).map((n) => <button key={n.t} type="button" aria-current={tab === n.t ? 'page' : undefined} onClick={() => go(n.t)}><Icon name={n.icon} size={22} />{n.label}</button>)}
        <button type="button" onClick={() => startScan()} aria-label="Bier scannen"><span className="mobcam"><Icon name="scan" size={25} /></span>Scannen</button>
        {NAV.slice(2).map((n) => <button key={n.t} type="button" aria-current={tab === n.t ? 'page' : undefined} onClick={() => go(n.t)}><Icon name={n.icon} size={22} />{n.label}</button>)}
      </nav>
      {profile && <Modal title="Mein Bierpass" onClose={() => { setProfile(false); setKiFokus(false); if (location.hash === '#profil') try { history.replaceState(null, '', '#' + tab); } catch { /* */ } }}><Profile focusKi={kiFokus} onDone={() => setProfile(false)} /></Modal>}
      {kontoFrage && !scan && !kiFrage && <KontoPrompt onClose={() => setKontoFrage(false)} />}
      {kiFrage && <KiPrompt
        onSetup={() => { setKiFrage(null); setKiFokus(true); setProfile(true); }}
        onDecline={() => { const i = kiFrage; setKiFrage(null); openScan(i); }}
        onLater={() => { const i = kiFrage; setKiFrage(null); openScan(i); }} />}
      {detail && <Detail beerId={detail} onClose={() => setDetail(null)} onRetaste={(id) => { setDetail(null); startScan({ beerId: id }); }} onEdit={(tid) => { setDetail(null); setScan({ editTastingId: tid }); }} />}
      {scan && <ScanFlow init={scan} onClose={() => setScan(null)} onSaved={(id) => { setScan(null); if (tab !== 'sammlung' && tab !== 'favoriten') go('sammlung'); setDetail(id); }} />}
      <div className="toasts" aria-live="polite">
        {s.toasts.map((t) => <div key={t.id} className="toast">{t.text}{t.action && <button type="button" className="linkbtn" onClick={() => { t.action!.run(); s.dismiss(t.id); }}>{t.action.label}</button>}</div>)}
      </div>
      {ds && <Modal title="Datenschutzhinweise" onClose={() => { setDs(false); try { history.replaceState(null, '', '#' + tab); } catch { /* */ } }}><Datenschutz /></Modal>}
    </>
  );
}
