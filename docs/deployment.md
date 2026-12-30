# Deploying Mon Ciné

Mon Ciné is a static React and Vite web app. Cloudflare Pages can publish the built site from GitHub and rebuild it when the main branch changes.

## Publish the site

1. Sign in to [Cloudflare](https://dash.cloudflare.com/) and open **Workers & Pages**.
2. Create a Pages project and connect the [Mon Ciné repository](https://github.com/has6niaina/mon-cine).
3. Select the production branch and build settings shown below.
4. Save and deploy. Cloudflare will display the project's `pages.dev` address after the build.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node.js | 22.12 or newer |

The free Pages plan includes static asset hosting. Functions and other services have their own usage limits. See [Cloudflare Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/) for current details.

## Publish from your computer

A Pages project made by direct upload is not linked to GitHub. Send the built site to it with:

~~~sh
npm ci
npm run build
npx wrangler pages deploy dist --project-name moncinema --branch main
~~~

Only what is in `dist` is published, so build from a clean copy of the branch you want online.

## Connect a domain

Choose and register an available domain with a registrar. Check both the first-year and renewal prices before buying. A domain registration is separate from site hosting.

In the Pages project, open **Custom domains** and follow the setup steps for the registered name. See [Cloudflare's custom domain guide](https://developers.cloudflare.com/pages/configuration/custom-domains/).

Possible names include `moncine.app`, `moncine.io`, and `moncine.com`. Availability and prices must be checked with the registrar.

## Future accounts and payments

The current release stores preferences and watch history in each browser. It does not have user accounts or payments. A future release can add an account service and a database for profiles and synced libraries. [Supabase](https://supabase.com/) is one option to evaluate.

For tips or subscriptions, choose a payment provider that supports receiving payouts in your country. Fees and eligibility depend on the provider and location. Review the terms for your content sources before monetizing the site. [TMDB's FAQ](https://developer.themoviedb.org/docs/faq) distinguishes non-commercial use from commercial licensing.

The website build does not host film files. Free films are streamed from Wikimedia Commons and the Internet Archive.
