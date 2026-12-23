# Our Family Photos — Select / Reject gallery

A responsive family photo gallery for thousands of photos. Each family member enters a name, browses a thumbnail grid, opens a larger preview, and explicitly chooses Select or Reject. Decisions are saved independently by browser session. The gallery fetches photo records in batches and paginates the visible grid for better performance.

## Photo folders on this Mac

The uploader can process the parent folder and all nested event folders in one run:

```text
/Users/nimalesh/Documents/Combined_Wedding_Photos/
├── Candid Photos/
├── Naluku Event/
└── Traditional Photos/
```

It creates optimized JPEG thumbnails while retaining each original filename in the gallery and database. It also uploads the original files, so the original photo can be retrieved later. Optionally, it saves a local copy of every thumbnail into a parallel folder tree.

## 1. Supabase setup

1. Create a project at https://supabase.com.
2. In SQL Editor, run the complete `supabase-setup.sql` file.
3. In Project Settings → API, copy the Project URL and anon/publishable key.
4. Create `.env` in this project root:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

5. Create `scripts/.env` with the service-role key (keep this secret; never add it to GitHub or Vercel):

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SECRET_SERVICE_ROLE_KEY
```

The SQL creates the public `family-photos` bucket and the photo/selection tables. The public bucket means anyone with the website link can view photos.

## Existing Supabase project: enable Select / Reject decisions

If you already deployed the earlier swipe version and your Supabase tables exist, run `supabase-gallery-migration.sql` once in Supabase Dashboard → SQL Editor before deploying this gallery version. It adds the `decision` column, enables updates for saved decisions, and updates the `get_my_selections` RPC to return each photo status. Existing rows are retained and treated as `selected`.

For a brand-new Supabase project, use the updated `supabase-setup.sql` instead.

## 2. Install uploader dependencies

```bash
cd scripts
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## 3. Generate thumbnails and upload all three folders

Run this from the `scripts` directory after creating `scripts/.env`:

```bash
set -a
source .env
set +a
python upload_photos.py "/Users/nimalesh/Documents/Combined_Wedding_Photos" \
  --thumbnail-dir "/Users/nimalesh/Documents/Combined_Wedding_Photos_Thumbnails" \
  --max-size 1200 --quality 82
```

The three subfolder names become the event filters: Candid Photos, Naluku Event, and Traditional Photos. Thumbnail files keep the same base filename and are saved under the corresponding subfolder in `Combined_Wedding_Photos_Thumbnails`. The uploader prints progress and can be run again safely after an interruption.

## 4. Run the website locally

From the project root (not scripts):

```bash
npm install
npm run dev
```

Open the localhost URL printed by Vite. Test a few selections.

## 5. Deploy and share

Push the project to a private GitHub repository (exclude both `.env` files), import it into https://vercel.com, add only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and deploy. Share the Vercel URL with family members.

## Selection behavior

- Swipe right / heart / Right Arrow: selected and saved.
- Swipe left / X / Left Arrow: skipped; if previously selected, it is removed from that person's picks.
- Previous photo allows moving back to the prior image.
- Every person has a separate selection session in that browser. Use the same browser/device to return to the same selections.
- The selected count and selected-only filter are per person.

## Export

From `scripts/`, load `.env` and run:

```bash
set -a; source .env; set +a
python export_selections.py
```

This exports selected original filenames and links to CSV. Anyone with the public website link can view the gallery; name entry is not identity verification.
