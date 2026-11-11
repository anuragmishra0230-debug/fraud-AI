# FraudShield AI

A responsive transaction-risk dashboard built with React, TypeScript, Vite, Tailwind CSS, Recharts, Framer Motion, Lucide icons, and InsForge.

## Run locally

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_INSFORGE_URL` and `VITE_INSFORGE_ANON_KEY` to the public URL and anon key for your InsForge project. Never put an InsForge API/admin key in a `VITE_*` variable.
3. Install dependencies and start the app:

   ```sh
   npm install
   npm run dev
   ```

The app requires an InsForge project. Users authenticate with email and password; verification and password-reset flows use the project's email-code configuration.

## Verify and build

```sh
npm run lint
npm run build
```

## InsForge backend

The checked-in migration creates the FraudShield tables, indexes, user-scoped row-level security policies, analytics and analysis RPCs, alert acknowledgement/realtime triggers, and private storage policies. The linked project also needs the private `fraudshield-files` bucket. Apply future schema changes using new migrations rather than modifying a migration that has already been applied.

The authenticated `analyze-transaction` edge function source is in `functions/analyze-transaction.ts`. Deploy or update it from the linked project with:

```sh
npx -y @insforge/cli functions deploy analyze-transaction --file ./functions/analyze-transaction.ts
```

The function validates the signed-in user and input, invokes the database's atomic demo-analysis function, and persists the transaction, analysis history, and any resulting alert. App data access remains user-scoped through InsForge RLS. CSV reports are uploaded to private storage and downloaded using a short-lived signed URL.

## Demo and model limitations

The current analysis uses configurable demo heuristics; it is not a trained or validated fraud model. Predictions, transaction outcomes, and generated alerts are simulated and are not verified findings. Accuracy is intentionally unevaluated because no labeled evaluation data is available. Do not use demo predictions to make real financial decisions.

The UI separates account/authentication, service calls, and reusable dashboard components so a future FastAPI/model service can replace the demo analysis function without reworking the navigation and reporting flows.
