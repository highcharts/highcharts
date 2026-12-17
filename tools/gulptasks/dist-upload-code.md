# Release uploads with `dist-upload-code`

## Before uploading

Run one upload per product at a time, including retries. Before the first
upload, copy the entire `build/dist/` directory and the product family's
`build-properties.json` outside the build directory. Record the Git revision
and upload flags with the copy. The next `gulp dist` normally deletes
`build/dist/`.

## Recover an interrupted or overlapping upload

Wait for all uploads of the affected product to stop. Identify the intended
release and compare the files in S3 with its saved build. JavaScript or product
metadata can be stale even when the ZIP matches its checksum.

- Check the versioned ZIP and its `.sha512` file, plus JavaScript and graphics
  at the major, minor and exact version paths.
- For a root upload, also check the root assets, the latest ZIP and checksum,
  and the product entries in `products.json` and `products.js`. The latest
  ZIP digest must match `zipSha512` in `products.json`. Both manifests must
  agree on `date` and `nr`.
- For an older-major hotfix, keep `--skip-root`. It leaves root assets,
  latest ZIPs and both manifests untouched.

If anything is missing or you cannot confirm that the files match, restore
the intended release's checkout, build properties and saved `build/dist/`.
Rerun `npx gulp dist-upload-code` with the original flags, then verify again.
Reusing the original ZIP lets the uploader restore a missing checksum.
Rebuilding can change the bytes if JavaScript embeds a different build date.
Publishing different ZIP bytes requires a new version.

## Cache purging

With `--bucket` alone, follow the release checklist for manual cache purging.
`--use-git-ignore-me` overrides `--bucket` and attempts automatic purges after
the S3 writes finish. If only purging failed or was interrupted, purge manually
without uploading again. If an S3 write also failed, recover the upload first.
After purging, verify the published files through the CDN.
