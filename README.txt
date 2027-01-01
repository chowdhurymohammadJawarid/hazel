HOW TO PUT HAZEL ONLINE (Windows)

1. Unzip this folder.
2. Install Node.js (LTS) from nodejs.org.
3. Make an API key at console.anthropic.com. Add a little money and set a spending limit.
4. Open the hazel-website folder. Click the address bar, type cmd, press Enter.
5. Type:  npx vercel
   Log in or sign up. Press Enter for the default answers.
6. On vercel.com open your project > Settings > Environment Variables.
   Name:  ANTHROPIC_API_KEY
   Value: your key
7. Back in the black window type:  npx vercel --prod
8. Open the link it shows. Hazel is live.

Never share your key. Never put it in index.html.

BACKUP AI (Gemini)
- Make a key at aistudio.google.com. Do NOT turn on billing if you want it free.
- In Vercel add: GEMINI_API_KEY = your key   (then run: npx vercel --prod)
- Optional: GEMINI_MODEL, DAILY_LIMIT (default 50)
- To test on your PC: make a file named .env.local with the two keys, then run: npx vercel dev
  Never share that file.
