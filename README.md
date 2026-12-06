# Restaurant Web Scrapper

A restaurant-focused website scraper built with React, Express, Node.js, and MongoDB. Paste a restaurant website URL to extract its title, description, menu-like content, contact details, headings, and useful links. Restaurant pages are stored in MongoDB and can be revisited in History.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- MongoDB Atlas connection string or a local MongoDB instance

## Setup

1. Install root tools: `npm install`
2. Install server and client packages: `npm --prefix server install` and `npm --prefix client install`
3. Copy `server/.env.example` to `server/.env`, then set `MONGO_URI` and `CLIENT_ORIGIN`.
4. Run `npm run dev` and open the Vite URL printed in the terminal.

For production, set `VITE_API_URL` to the public API origin (see `client/.env.example`), build the client with `npm run build`, set `NODE_ENV=production`, and deploy the client static assets and Express service. Configure `CLIENT_ORIGIN` for the deployed client domain and use a MongoDB database with network access restricted to the application. The client and API are separate services; configure the static host to serve the SPA fallback for client routes.

## API

- `GET /api/health` reports service and database readiness.
- `POST /api/scrapes` accepts `{ "url": "https://restaurant.example" }`, fetches and validates the page, then stores extracted restaurant data.
- `GET /api/scrapes` lists saved records; `GET /api/scrapes/:id` returns one record.

The scraper only accepts public HTTP(S) destinations, follows a small number of validated redirects, and rejects pages without restaurant/menu signals. Websites can block automated requests or render content only in JavaScript; those pages may not be scrapeable by this HTML-based implementation. Respect each site's terms and applicable law.
