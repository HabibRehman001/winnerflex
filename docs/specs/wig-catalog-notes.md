# WIG catalog notes (1-page)

**Source:** WinnerFlex ISO extract — demo `WINN*.EXE` ZIP packages → `CODEPICS/*.wig`  
**Artifact detail:** `iso_re_artifacts/full_extract/WIG_FORMAT_NOTES.md`

## What a `.wig` is

A **ZIP file** (magic `PK\x03\x04`) with usually **one** deflated member. Member names are role labels:

| Member | Typical use |
| --- | --- |
| `JPG` / `jpg` | Article / code picture |
| `txt` | Use-codes / text (`UseCodes.wig`) |
| `db` | Thumbnail store (`Thumbs.wig`) |

## Picture payloads are not JPEG

After unzip, `JPG` members start with fixed magic **`DE B9 9D 81`**, not `FF D8 FF`. Entropy is high; treat as **Winner-proprietary image bytes** until a decoder exists.

```
.wig → ZIP → member "JPG" → [DE B9 9D 81 || proprietary body]
```

## Clean-room guidance

1. Read with a normal ZIP library.  
2. Do not feed member bytes to a JPEG decoder as-is.  
3. Keep opaque storage or map codes → extracted member blobs for later decode.

Demo outer `WINN*.EXE` / `WINP*.EXE` files are likewise **ZIPs misnamed as EXE** (catalogue packages), not Windows PE binaries.
