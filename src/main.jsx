import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { Camera, Check, ChevronLeft, ChevronRight, Circle, Filter, Heart, Image as ImageIcon, LoaderCircle, Search, X } from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;
const localKey = 'family-photo-selector-v1';
const PAGE_SIZE = 60;
const FETCH_SIZE = 500;

function App() {
  const [name, setName] = useState(localStorage.getItem(`${localKey}-name`) || '');
  const [session, setSession] = useState(localStorage.getItem(`${localKey}-session`) || '');
  const [photos, setPhotos] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [album, setAlbum] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [previewId, setPreviewId] = useState(null);
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    if (!supabase) {
      setError('Supabase is not configured. Add the project URL and public key to your deployment environment variables.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // Supabase's default REST limit is often 1,000 rows. Fetch in pages so the whole gallery is available.
        const allPhotos = [];
        for (let from = 0; ; from += FETCH_SIZE) {
          const { data, error: fetchError } = await supabase
            .from('photos')
            .select('id,file_name,public_url,album')
            .order('album')
            .order('file_name')
            .range(from, from + FETCH_SIZE - 1);
          if (fetchError) throw fetchError;
          allPhotos.push(...(data || []));
          if (!data || data.length < FETCH_SIZE) break;
        }
        if (cancelled) return;
        setPhotos(allPhotos);

        const savedSession = localStorage.getItem(`${localKey}-session`);
        if (savedSession) {
          const { data, error: selectionError } = await supabase.rpc('get_my_selections', { p_session_id: savedSession });
          if (selectionError) throw selectionError;
          const restored = {};
          (data || []).forEach((row) => { restored[row.photo_id] = row.decision || 'selected'; });
          if (!cancelled) setDecisions(restored);
        }
      } catch (e) {
        if (!cancelled) setError(e.message || 'Could not load the photo gallery.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const enter = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const nextSession = session || crypto.randomUUID();
    localStorage.setItem(`${localKey}-name`, cleanName);
    localStorage.setItem(`${localKey}-session`, nextSession);
    setName(cleanName);
    setSession(nextSession);
  };

  const albums = useMemo(() => [...new Set(photos.map((p) => p.album).filter(Boolean))].sort(), [photos]);
  const filteredPhotos = useMemo(() => photos.filter((photo) => {
    const status = decisions[photo.id] || 'pending';
    const matchesAlbum = album === 'all' || photo.album === album;
    const matchesStatus = filter === 'all' || status === filter;
    const matchesSearch = !search || photo.file_name.toLowerCase().includes(search.toLowerCase());
    return matchesAlbum && matchesStatus && matchesSearch;
  }), [photos, decisions, album, filter, search]);

  useEffect(() => { setPage(0); }, [filter, album, search]);

  const pageCount = Math.max(1, Math.ceil(filteredPhotos.length / PAGE_SIZE));
  const visiblePhotos = filteredPhotos.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selectedCount = Object.values(decisions).filter((v) => v === 'selected').length;
  const rejectedCount = Object.values(decisions).filter((v) => v === 'rejected').length;
  const pendingCount = Math.max(0, photos.length - selectedCount - rejectedCount);
  const previewPhoto = previewId == null ? null : photos.find((p) => String(p.id) === String(previewId));

  const setDecision = useCallback(async (photo, decision) => {
    if (!photo || savingId != null || !session || !supabase) return;
    const previous = decisions[photo.id];
    if (previous === decision) return;
    setSavingId(photo.id);
    setError('');
    setDecisions((old) => ({ ...old, [photo.id]: decision }));
    try {
      if (decision === 'pending') {
        const { error: saveError } = await supabase.from('selections').delete().eq('session_id', session).eq('photo_id', photo.id);
        if (saveError) throw saveError;
      } else {
        const { error: saveError } = await supabase.from('selections').upsert({
          session_id: session,
          person_name: name,
          photo_id: photo.id,
          decision,
        }, { onConflict: 'session_id,photo_id' });
        if (saveError) throw saveError;
      }
    } catch (e) {
      setDecisions((old) => {
        const next = { ...old };
        if (previous) next[photo.id] = previous;
        else delete next[photo.id];
        return next;
      });
      setError(`Could not save ${decision} decision: ${e.message || 'Database error'}`);
    } finally {
      setSavingId(null);
    }
  }, [decisions, name, savingId, session]);

  const movePreview = (direction) => {
    if (!previewPhoto) return;
    const currentIndex = filteredPhotos.findIndex((p) => p.id === previewPhoto.id);
    const next = filteredPhotos[currentIndex + direction];
    if (next) setPreviewId(next.id);
  };

  useEffect(() => {
    if (!previewPhoto) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setPreviewId(null);
      if (event.key === 'ArrowLeft') movePreview(-1);
      if (event.key === 'ArrowRight') movePreview(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!session) return (
    <main className="welcome">
      <div className="welcome-card">
        <div className="mark"><Camera size={25} /></div>
        <p className="eyebrow">A LITTLE FAMILY PROJECT</p>
        <h1>Our memories,<br /><i>your favourites.</i></h1>
        <p className="intro">Browse the gallery, open any photo, and choose Select or Reject. Your decisions are saved separately.</p>
        <label className="field-label" htmlFor="person-name">YOUR NAME</label>
        <input id="person-name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enter()} placeholder="e.g. Priya" autoFocus />
        <button className="primary full" onClick={enter} disabled={!name.trim()}>Open photo gallery <ChevronRight size={18} /></button>
        <p className="small-note">Use the same browser and device to return to your selections.</p>
      </div>
    </main>
  );

  return (
    <div className="app">
      <header>
        <div className="brand"><div className="brand-icon"><Camera size={20} /></div><div><b>Our Family Photos</b><span>THE FAMILY PHOTO GALLERY</span></div></div>
        <div className="profile"><span className="avatar">{name.slice(0, 1).toUpperCase()}</span><span>{name}</span></div>
      </header>
      <main className="gallery-content">
        <section className="topline">
          <div><p className="eyebrow">YOUR PERSONAL SELECTION</p><h1>Keep the <i>memories.</i></h1><p className="intro">Browse every photo. Open a preview and choose Select or Reject.</p></div>
          <div className="pick-count"><strong>{selectedCount.toLocaleString()}</strong><span>SELECTED BY YOU</span></div>
        </section>

        {error && <div className="notice"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}

        <section className="stats-row">
          <div><strong>{photos.length.toLocaleString()}</strong><span>TOTAL PHOTOS</span></div>
          <div><strong className="selected-number">{selectedCount.toLocaleString()}</strong><span>SELECTED</span></div>
          <div><strong className="rejected-number">{rejectedCount.toLocaleString()}</strong><span>REJECTED</span></div>
          <div><strong>{pendingCount.toLocaleString()}</strong><span>PENDING</span></div>
        </section>

        <section className="toolbar">
          <label className="event-filter"><Filter size={15} /><span>EVENT</span><select value={album} onChange={(e) => setAlbum(e.target.value)}><option value="all">All events</option>{albums.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
          <label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search filename…" /></label>
        </section>
        <nav className="filter-tabs" aria-label="Photo status filters">
          {[['all', `All photos (${photos.length})`], ['pending', `Pending (${pendingCount})`], ['selected', `Selected (${selectedCount})`], ['rejected', `Rejected (${rejectedCount})`]].map(([value, label]) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>)}
        </nav>

        {loading ? <div className="loading"><LoaderCircle className="spin" /> Loading all photos…</div> : photos.length === 0 ? <div className="empty"><Camera size={32} /><h3>No photos uploaded yet</h3><p>Upload your photo folders to Supabase to start.</p></div> : filteredPhotos.length === 0 ? <div className="empty"><ImageIcon size={32} /><h3>No matching photos</h3><p>Try another event, status filter or filename.</p></div> : (
          <>
            <div className="gallery-heading"><span>Showing {(page * PAGE_SIZE + 1).toLocaleString()}–{Math.min((page + 1) * PAGE_SIZE, filteredPhotos.length).toLocaleString()} of {filteredPhotos.length.toLocaleString()} photos</span><span>Choose a photo to preview</span></div>
            <section className="photo-grid">
              {visiblePhotos.map((photo) => {
                const status = decisions[photo.id] || 'pending';
                return <article className={`photo-tile ${status}`} key={photo.id}>
                  <button className="thumbnail-button" onClick={() => setPreviewId(photo.id)} aria-label={`Preview ${photo.file_name}`}>
                    <img src={photo.public_url} alt={photo.file_name} loading="lazy" />
                    <span className={`status-pill ${status}`}>{status === 'selected' ? <><Check size={12} /> Selected</> : status === 'rejected' ? <><X size={12} /> Rejected</> : <><Circle size={9} /> Pending</>}</span>
                  </button>
                  <div className="tile-info"><span className="tile-album">{photo.album || 'Family Photos'}</span><strong title={photo.file_name}>{photo.file_name}</strong></div>
                  <div className="tile-actions">
                    <button className={`tile-select ${status === 'selected' ? 'chosen' : ''}`} disabled={savingId === photo.id} onClick={() => setDecision(photo, status === 'selected' ? 'pending' : 'selected')}><Check size={14} /> {status === 'selected' ? 'Selected' : 'Select'}</button>
                    <button className={`tile-reject ${status === 'rejected' ? 'chosen' : ''}`} disabled={savingId === photo.id} onClick={() => setDecision(photo, status === 'rejected' ? 'pending' : 'rejected')}><X size={14} /> {status === 'rejected' ? 'Rejected' : 'Reject'}</button>
                  </div>
                </article>;
              })}
            </section>
            {pageCount > 1 && <div className="pagination"><button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}><ChevronLeft size={16} /> Previous</button><span>Page {page + 1} of {pageCount}</span><button onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1}>Next <ChevronRight size={16} /></button></div>}
          </>
        )}
        <footer><span>Made for the moments that matter.</span><span>Your decisions save automatically.</span></footer>
      </main>

      {previewPhoto && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPreviewId(null); }}>
        <section className="preview-modal" role="dialog" aria-modal="true" aria-label={`Preview ${previewPhoto.file_name}`}>
          <div className="preview-top"><div><span>{previewPhoto.album || 'Family Photos'}</span><strong>{previewPhoto.file_name}</strong></div><button className="close-preview" onClick={() => setPreviewId(null)} aria-label="Close preview"><X size={21} /></button></div>
          <div className="preview-image-wrap"><button className="preview-nav prev" onClick={() => movePreview(-1)} aria-label="Previous photo"><ChevronLeft /></button><img src={previewPhoto.public_url} alt={previewPhoto.file_name} /><button className="preview-nav next" onClick={() => movePreview(1)} aria-label="Next photo"><ChevronRight /></button></div>
          <div className="preview-bottom"><span className={`preview-status ${decisions[previewPhoto.id] || 'pending'}`}>{(decisions[previewPhoto.id] || 'pending').toUpperCase()}</span><div className="preview-actions"><button className="modal-reject" disabled={savingId === previewPhoto.id} onClick={() => setDecision(previewPhoto, decisions[previewPhoto.id] === 'rejected' ? 'pending' : 'rejected')}><X size={17} /> {decisions[previewPhoto.id] === 'rejected' ? 'Undo reject' : 'Reject'}</button><button className="modal-select" disabled={savingId === previewPhoto.id} onClick={() => setDecision(previewPhoto, decisions[previewPhoto.id] === 'selected' ? 'pending' : 'selected')}><Check size={17} /> {decisions[previewPhoto.id] === 'selected' ? 'Selected' : 'Select photo'}</button></div></div>
          {savingId === previewPhoto.id && <div className="modal-saving"><LoaderCircle className="spin" /> Saving decision…</div>}
        </section>
      </div>}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
