# Afterglow personal music page

A responsive static website with liquid-glass styling and an owner editor backed by Supabase Auth and row-level security.

The landing page displays the saved name and selected song. Instagram and GitHub labels always appear beneath the song panel; valid configured handles become links, while missing handles show “handle not set.” The song panel sits low in the hero across screen sizes; on phone-width screens the hero fills the first viewport and the car video is framed without cropping, with the lower-page sections after it.

The supplied portrait MP4 (`car_AKKU1003_HSRP.mp4`) loops silently as the background. The clip’s embedded soundtrack is the default audio and stays synchronized with the video; it is a short preview, not a full track. The page attempts sound autoplay; browsers may block it, in which case the visitor can use Play. The main player sits at the bottom of the first-screen hero, separated from the display name to leave the video visible; track choices and volume controls follow the hero. Visitors can enter their own lyrics or transcript and display them while the page is open. macOS does not allow an ordinary website to draw over the secure Lock Screen or remain visible during sleep, so lyric display is limited to an awake, open browser page. The page does not request location access or fetch weather.

The public name and song fields are read-only, and the empty social-profile rows are hidden. The editor is at `/admin.html`; only a Supabase user UUID added to `site_admins` can update the public settings. The public anon key is intended for browser use; never put a Supabase service-role key in `config.js`.

## Run locally

From the project root:

```sh
python3 -m http.server 8000 --directory website
```

Visit <http://localhost:8000>. Press `Ctrl+C` in the terminal to stop the server. There is no build step. The Supabase JavaScript client is loaded from jsDelivr; without backend configuration, the page uses its built-in preview settings and the admin panel shows setup guidance.

## Publishing

The GitHub Pages workflow deploys the repository root whenever changes are pushed to `main`. The unused `car-background.mp4` is excluded; the active `car_AKKU1003_HSRP.mp4` clip is published with the site.

## Connect the owner editor

The Supabase integration is implemented but not connected to a project yet. To enable it:

1. Create a Supabase project and copy its Project URL and public anon/publishable key into `supabaseUrl` and `supabaseAnonKey` in `config.js`. These values are public; do not use the service-role key.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. Ensure `site_settings` and the `is_site_admin` function are exposed to the Data API if your project's API settings require explicit exposure.
3. In Supabase Auth, disable public sign-ups and create your owner user.
4. Copy that user's UUID from Auth > Users, then run this in the SQL Editor, replacing the placeholder with your UUID:

   ```sql
   insert into public.site_admins (user_id)
   values ('YOUR_AUTH_USER_UUID')
   on conflict (user_id) do nothing;
   ```

5. Open `/admin.html` and sign in. The editor can change the display name, choose the Original loop or audio embedded in the supplied video, and set Instagram/GitHub handles. Public visitors can read these settings; database row-level security permits updates only for the allow-listed user UUID. Changes appear on the public page after reload.

Until Supabase is configured, the site is only a local preview with built-in defaults; a read-only browser field alone is not a security boundary. The site has not been published or connected to a hosting provider.

## Personalize

For local development only, edit the initial values in `index.html` and the selected-track setting in `app.js` to change the displayed name, song, or profile handles. A secure owner-only admin panel requires a backend; none is configured or deployed.
