# Product details import

`details.json`: sizes, materials, finishes, features and options (variants) for 107 existing products.
`views.json`: products without options that get 4 photos (main + detail, flat lay, in use).
`vehicle.json`: the Vehicle Branding category (6 new products, 7 existing ones linked).

Specs are facts gathered from supplier product pages; descriptions are written for this site.
Both imports are safe to re-run (variant photos are kept by name).

```bash
npx convex run catalogDetails:importDetails "$(cat scripts/catalog-details/details.json)"
npx convex run catalogDetails:setupCategory "$(cat scripts/catalog-details/vehicle.json)"
npx convex run catalogDetails:variantPhotosUntilDone      # photos for every option
npx convex run catalogSeeds:photosUntilDone               # photos for the new vehicle products
npx convex run catalogSeeds:generateCategoryCovers        # Vehicle Branding cover
npx convex run catalogDetails:extraViewsUntilDone "$(cat scripts/catalog-details/views.json)"  # 4 photos for products without options
```

Add `--prod` to run against the live site.

## Partner photos (dlxprint)

`photos.json` lists dlxprint photos for each product: option photos are matched
by option name, and `images` replace the photos of products without options.
Import it in chunks (one action has a 10-minute limit):

```bash
for i in $(seq 0 8 96); do npx convex run --prod catalogDetails:importPhotos "$(python3 -c "import json;d=json.load(open('scripts/catalog-details/photos.json'));print(json.dumps({'items':d['items'][$i:$i+8]}))")"; done
```

`catalogDetails:stopPhotoJobs` stops the AI option-photo and extra-view jobs.
