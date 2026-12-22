#!/usr/bin/env python3
"""Export all family selections to CSV using the Supabase service-role key."""
import csv, os
from supabase import create_client
url=os.getenv('SUPABASE_URL'); key=os.getenv('SUPABASE_SERVICE_ROLE_KEY')
if not url or not key: raise SystemExit('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.')
sb=create_client(url,key)
rows=sb.table('selections').select('person_name,session_id,photo_id,photos(file_name,album,original_url)').order('person_name').execute().data
with open('family_photo_selections.csv','w',newline='',encoding='utf-8-sig') as f:
 w=csv.writer(f); w.writerow(['Family member','Photo ID','Filename','Album','Original photo URL'])
 for r in rows:
  ph=r.get('photos') or {}; w.writerow([r['person_name'],r['photo_id'],ph.get('file_name',''),ph.get('album',''),ph.get('original_url','')])
print(f'Exported {len(rows)} selections to family_photo_selections.csv')
