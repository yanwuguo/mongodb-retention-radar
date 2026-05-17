# MongoDB Retention Radar

MongoDB Retention Radar is a Google Cloud Rapid Agent Hackathon project for the MongoDB MCP track.

It is a Gemini-ready customer-success agent that reads account, usage, ticket, and renewal data through MongoDB MCP-style tools, identifies the highest-risk renewal, and writes back a playbook.

## Hackathon Fit

Target: [Google Cloud Rapid Agent Hackathon](https://rapid-agent.devpost.com/)  
Track: MongoDB MCP  
Deadline: June 11, 2026, 2:00 PM PDT  
Prize pool: $60,000 cash across partner tracks

The contest asks for a functional agent powered by Gemini and Google Cloud Agent Builder that integrates a partner MCP server. This repository provides:

- a working retention-risk UI;
- a Node API that calls MongoDB MCP-style find, aggregate, and insert tools;
- an optional Gemini call path through `GEMINI_API_KEY`;
- a deterministic fallback so judges can run the demo without secrets;
- a migration path from the simulator to MongoDB's official MCP server.

MongoDB MCP docs: https://www.mongodb.com/docs/mcp-server/overview/

## Run

```bash
cd /Users/ang/Desktop/YG/ideas/mongodb-retention-radar
npm start
```

Open `http://localhost:4196`.

With Gemini:

```bash
GEMINI_API_KEY=... npm start
```

## What It Demonstrates

MongoDB Retention Radar acts like a customer-success operator:

1. Finds account and renewal records through a MongoDB-compatible MCP tool.
2. Aggregates renewal risk from health, usage decline, support tickets, seat utilization, and champion status.
3. Selects the highest-risk account.
4. Builds a renewal save plan.
5. Writes the playbook back to a simulated MongoDB collection.

## Production Google Cloud Path

For a full hackathon submission, deploy this app to Cloud Run, connect planning through Google Cloud Agent Builder or Gemini, and replace the simulator with MongoDB's official MCP server.

Recommended deployment shape:

- Cloud Run: host the app and MCP adapter.
- Secret Manager: store `GEMINI_API_KEY` and MongoDB connection credentials.
- Agent Builder or Vertex AI: route customer-success reasoning through Gemini.
- MongoDB Atlas plus MongoDB MCP Server: provide account, support, usage, and playbook collections.

## Devpost Draft

Project name: MongoDB Retention Radar

Short description:
A Gemini-ready MongoDB MCP agent that detects risky renewals, explains the churn drivers, and writes back a customer-success playbook.

Inspiration:
Customer-success teams often have all the signals they need, but they are scattered across collections, support threads, usage metrics, and renewal dates. Retention Radar turns those database signals into an actionable save plan.

What it does:
The agent queries MongoDB-compatible MCP tools, aggregates renewal risk, selects the most urgent account, explains the risk drivers, recommends a playbook, and writes the playbook back into the database.

How it was built:
Node.js, static HTML/CSS/JS, MongoDB MCP-style tool adapter, optional Gemini JSON planning through `GEMINI_API_KEY`, and deterministic fallback planning for no-secret local demos.

What is next:
Deploy to Cloud Run, connect Google Cloud Agent Builder, switch from simulated MCP tools to MongoDB's official MCP server, and write plans into MongoDB Atlas.
