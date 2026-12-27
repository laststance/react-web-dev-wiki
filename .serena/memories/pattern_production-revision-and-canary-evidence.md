## Pattern: Verify the deployed revision and preserve canary incidents

**Context**: Hosting status, CI, browser journeys, and post-release monitoring each answer different release questions.

**Solution**: Record the merged Git SHA, verify main CI on the same SHA, and compare the production deployment's Git metadata with it. Run the public browser journeys under the production alias. Record canary duration, routes, functional errors, and performance alerts separately. Track whether alerts recovered, and keep resolved confirmed alerts in the overall run result. Label a monitoring-start reference as post-deploy when a pre-deploy baseline was unavailable.

**Example**: PR #1 merged at ece3093ac602f2db80fbb41eb0595059fe494262 and the Laststance Vercel production record carried that SHA. The canary saw 60 HTTP-200 navigations with no console errors or internal 404s. Its outcome remained DEGRADED because one relative performance alert was confirmed and later resolved.

**When to Use**: Publishing updates to the wiki or interpreting a previous production verification report.