# Deuterocanon (Apocrypha) Books Not Loading - Root Cause Analysis

## Problem
Deuterocanon books (WIS, TOB, JDT, SIR, BAR, 1MA, 2MA) show "Audio Only" with no text content in VIELHG and ENGWEB Bibles.

## Root Cause
**The DBP API does not provide filesets for Apocrypha books.**

### Evidence
Run this check to verify:
```bash
curl -s "http://localhost:3000/api/bibles/VIELHG" | python3 -c "
import sys, json
data = json.loads(sys.stdin.read()).get('data', {})
filesets = [f for fs in data.get('filesets', {}).values() for f in fs]
print('Filesets by size:')
sizes = {}
for fs in filesets:
    size = fs.get('size')
    sizes[size] = sizes.get(size, 0) + 1
for size in sorted(sizes.keys()):
    print(f'  {size}: {sizes[size]}')
"
```

### Current VIELHG Filesets
```
dbp-prod:
  OT:  3 filesets (text_plain, text_json, text_usx)
  NT:  7 filesets (audio, audio_drama, text_plain, text_json, text_usx)
  OTP: 4 filesets (audio, audio_drama - Old Testament Portion)

dbp-vid:
  NTP: 1 fileset  (video_stream - New Testament Portion)

MISSING:
  AP:  0 filesets (NO Apocrypha filesets!)
```

## Why It Fails
The filtering logic in `getValidFilesetsByBook()` requires:

1. **Testament Match**: `filesetMetadata.testament.includes(book.testament)`
   - For AP books: `"NT".includes("AP")` = false ❌
   - For AP books: `"OT".includes("AP")` = false ❌
   - Even "C" (complete) filesets would need to include "AP" in their size code

2. **Book Allowed**: `filesetMetadata.booksAllowed[book.book_id]`
   - WIS not in VIELHGO_ET.books
   - WIS not in VIELHGN_ET.books
   - Result: No filesets match

## Solution
The DBP API backend needs to be updated to provide filesets for Apocrypha books.

### Option 1: Add AP Filesets
Add filesets with size code "AP":
```json
{
  "id": "VIELHGAP_ET",
  "type": "text_plain",
  "size": "AP"
}
```

### Option 2: Extend Complete Filesets
Modify existing "C" (complete) filesets to include "AP" in size:
```json
{
  "id": "VIELHGC_ET",
  "type": "text_plain",
  "size": "OTNTAP"
}
```

### Option 3: Remove AP Books
If filesets will never support AP books, remove them from Bible definition.

## Code Status
✅ **Code is correct** - Fixed saga to use: `c.testament || c.book_testament`

The issue is purely a **backend data configuration problem**, not a frontend code bug.

## Testing
To replicate this scenario:

1. **Verify current state:**
   ```bash
   curl -s http://localhost:3000/bible/VIELHG/WIS/1 | grep '"activeFilesets":\[\]'
   # Shows 0 filesets for WIS
   ```

2. **Compare with NT book:**
   ```bash
   curl -s http://localhost:3000/bible/VIELHG/MAT/1 | grep '"activeFilesets"' | wc -l
   # Shows 7+ filesets for MAT
   ```

## Files Involved
- `app/utils/getValidFilesetsByBook.js` - Filters filesets (✓ working)
- `app/utils/getBookMetaData.js` - Fetches book metadata (✓ working)
- `app/containers/HomePage/saga.js` - Testament map (✓ FIXED)
- `pages/app.js` - SSR entry point (✓ working)
