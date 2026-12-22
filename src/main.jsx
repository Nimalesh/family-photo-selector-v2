import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {Camera, Check, ChevronLeft, ChevronRight, Heart, LoaderCircle, RotateCcw, X} from 'lucide-react';
import './style.css';

const url=import.meta.env.VITE_SUPABASE_URL, key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase=url&&key?createClient(url,key):null;
const localKey='family-photo-selector-v1';
function App(){
 const [name,setName]=useState(localStorage.getItem(localKey+'-name')||'');
 const [session,setSession]=useState(localStorage.getItem(localKey+'-session')||'');
 const [photos,setPhotos]=useState([]),[selected,setSelected]=useState(new Set()),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [index,setIndex]=useState(0),[filter,setFilter]=useState('all'),[album,setAlbum]=useState('all'),[saving,setSaving]=useState(false),[savedAt,setSavedAt]=useState(null);
 const dragStart=useRef(null);
 useEffect(()=>{if(!supabase){setError('Supabase is not configured. Add the project URL and public key to .env, then restart.');setLoading(false);return;}(async()=>{
  const {data,error:e}=await supabase.from('photos').select('id,file_name,public_url,album').order('album').order('file_name');
  if(e)setError(e.message);else setPhotos(data||[]);
  const saved=localStorage.getItem(localKey+'-session');
  if(saved){const {data:picks,error:se}=await supabase.rpc('get_my_selections',{p_session_id:saved});if(!se)setSelected(new Set((picks||[]).map(x=>x.photo_id)));else setError(se.message);}
  setLoading(false);
 })();},[]);
 const enter=()=>{const n=name.trim();if(!n)return;const s=session||crypto.randomUUID();localStorage.setItem(localKey+'-name',n);localStorage.setItem(localKey+'-session',s);setName(n);setSession(s);};
 const albums=useMemo(()=>[...new Set(photos.map(p=>p.album).filter(Boolean))].sort(),[photos]);
 const queue=useMemo(()=>photos.filter(p=>(album==='all'||p.album===album)&&(filter==='selected'?selected.has(p.id):filter==='unselected'?!selected.has(p.id):true)),[photos,album,filter,selected]);
 const current=queue[index]||null;
 useEffect(()=>{setIndex(0);},[filter,album]);
 const decide=async(keep)=>{if(!current||saving)return;const photo=current,was=selected.has(photo.id);if(was!==keep){const next=new Set(selected);keep?next.add(photo.id):next.delete(photo.id);setSelected(next);setSaving(true);
   const result=keep?await supabase.from('selections').upsert({session_id:session,person_name:name,photo_id:photo.id},{onConflict:'session_id,photo_id',ignoreDuplicates:true}):await supabase.from('selections').delete().eq('session_id',session).eq('photo_id',photo.id);
   setSaving(false);if(result.error){setSelected(selected);setError('Could not save choice: '+result.error.message);}else setSavedAt(new Date());}
  const willDisappear=(filter==='unselected'&&keep)||(filter==='selected'&&!keep);
  setIndex(i=>Math.min(i+(willDisappear?0:1),queue.length));
 };
 const goBack=()=>setIndex(i=>Math.max(0,i-1));
 const onPointerDown=e=>{dragStart.current={x:e.clientX,y:e.clientY};};
 const onPointerUp=e=>{if(!dragStart.current||!current||saving)return;const dx=e.clientX-dragStart.current.x,dy=e.clientY-dragStart.current.y;dragStart.current=null;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.15)decide(dx>0);};
 useEffect(()=>{const handler=e=>{if(!session||saving||!current)return;if(e.key==='ArrowRight'){e.preventDefault();decide(true);}if(e.key==='ArrowLeft'){e.preventDefault();decide(false);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);});
 if(!session)return <main className="welcome"><div className="welcome-card"><div className="mark"><Camera size={25}/></div><p className="eyebrow">A LITTLE FAMILY PROJECT</p><h1>Our memories,<br/><i>your favourites.</i></h1><p className="intro">One photo at a time. Swipe right to select it, or left to skip it. Your choices are saved separately.</p><label className="field-label">YOUR NAME</label><input value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&enter()} placeholder="e.g. Priya" autoFocus/><button className="primary full" onClick={enter} disabled={!name.trim()}>Start selecting <ChevronRight size={18}/></button><p className="small-note">Use the same browser and device to return to your selections.</p></div></main>;
 return <div className="app"><header><div className="brand"><div className="brand-icon"><Camera size={20}/></div><div><b>Our Family Photos</b><span>THE FAMILY PHOTO PICKER</span></div></div><div className="profile"><span className="avatar">{name.slice(0,1).toUpperCase()}</span><span>{name}</span></div></header>
 <main className="swipe-content"><section className="topline"><div><p className="eyebrow">YOUR PERSONAL SELECTION</p><h1>Keep the <i>memories.</i></h1><p className="intro">Swipe right to select. Swipe left to skip.</p></div><div className="pick-count"><strong>{selected.size.toLocaleString()}</strong><span>SELECTED BY YOU</span></div></section>
 {error&&<div className="notice"><span>{error}</span><button onClick={()=>setError('')}><X size={16}/></button></div>}
 <section className="filters"><label>EVENT<select value={album} onChange={e=>setAlbum(e.target.value)}><option value="all">All events</option>{albums.map(a=><option key={a} value={a}>{a}</option>)}</select></label><div className="filter-tabs"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>All</button><button className={filter==='unselected'?'active':''} onClick={()=>setFilter('unselected')}>To review</button><button className={filter==='selected'?'active':''} onClick={()=>setFilter('selected')}>Selected ({selected.size})</button></div></section>
 {loading?<div className="loading"><LoaderCircle className="spin"/> Loading photos…</div>:photos.length===0?<div className="empty"><Camera size={32}/><h3>No photos uploaded yet</h3><p>Upload your three photo folders to Supabase to start.</p></div>:!current?<div className="finished"><div className="finish-icon"><Check size={30}/></div><p className="eyebrow">YOU'RE ALL CAUGHT UP</p><h2>{queue.length?'Lovely choices.':'No photos in this view.'}</h2><p>You have selected <b>{selected.size}</b> photos. You can revisit your picks or change the event filter.</p><button className="primary" onClick={()=>{setFilter('all');setIndex(0);}}><RotateCcw size={17}/> Review all photos again</button></div>:<div className="review-layout">
 <div className="progress-line"><span>{index+1} <i>of</i> {queue.length.toLocaleString()}</span><div><span style={{width:`${Math.min(100,index/Math.max(queue.length,1)*100)}%`}}/></div><span>{selected.size} picked</span></div>
 <div className="photo-stage"><button className="side-skip" onClick={()=>decide(false)} disabled={saving} aria-label="Skip photo"><X size={22}/></button><div className="swipe-card" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={()=>dragStart.current=null}><img src={current.public_url} alt={current.file_name} draggable="false"/><div className="photo-overlay"><span className="album-label">{current.album}</span><strong>{current.file_name}</strong></div>{saving&&<div className="saving-overlay"><LoaderCircle className="spin"/> Saving choice…</div>}</div><button className="side-pick" onClick={()=>decide(true)} disabled={saving} aria-label="Select photo"><Heart size={22}/></button></div>
 <div className="decision-row"><button className="decision skip" onClick={()=>decide(false)} disabled={saving}><X size={20}/><span>SKIP</span><small>Swipe left</small></button><button className="decision select" onClick={()=>decide(true)} disabled={saving}><Heart size={20}/><span>SELECT</span><small>Swipe right</small></button></div>
 <div className="under-card"><button onClick={goBack} disabled={index===0}><ChevronLeft size={16}/> Previous photo</button><span>{saving?'Saving…':savedAt?'Saved automatically':'Choices save automatically'}</span><span className="keys">← Skip&nbsp;&nbsp; → Select</span></div></div>}
 <footer><span>Made for the moments that matter.</span><span>{saving?'Saving…':'Your selections are independent'}</span></footer></main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
