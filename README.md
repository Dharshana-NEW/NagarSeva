<div align="center">

# NagarSeva 2.0

**A bilingual, voice-first civic complaint management system for citizens who cannot read or write**

![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-000000?style=flat&logo=express&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Status](https://img.shields.io/badge/status-in%20development-orange)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Problem Statement](#problem-statement)
- [Modules](#modules)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [System Flow](#system-flow)
- [Getting Started](#getting-started)
- [Roadmap](#roadmap)
- [Related Work](#related-work)
- [Author](#author)

---

## Overview

**NagarSeva 2.0** is my final-year B.E. Computer Science and Engineering project. It lets citizens report public issues such as garbage overflow, water leakage, damaged roads and faulty street lights through a **voice-based conversation in Tamil or English**, so that people who cannot read or write can still raise complaints on their own.

The application is mobile-first. A voice chatbot asks the citizen simple questions one at a time and fills in the complaint form automatically. Administrators get tracking, location-based reporting and AI-assisted insights.

It extends my earlier mini project, **OneTap Civic**.

## Problem Statement

Conventional complaint portals assume that users can read, type and fill forms. This excludes illiterate and low-literacy citizens, and elderly users, who are often the people most affected by civic problems. Complaints are also hard to track after submission, and authorities have no easy way to find the underlying cause of repeated issues or to confirm that a problem was actually fixed.

NagarSeva 2.0 addresses these gaps with a no-typing citizen flow, bilingual voice interaction, AI-based analysis and photo-based proof of resolution.

## Modules

Phase 1 of the project is organised into five modules:

| # | Module | Description |
|---|--------|-------------|
| 1 | Voice-first civic chatbot | Asks questions by voice and auto-fills the complaint form, so no typing is needed |
| 2 | Tamil and English conversation | Natural bilingual conversation, so citizens can speak in the language they prefer |
| 3 | Voice complaint status and help assistant | Lets citizens check the status of a complaint and get help by voice |
| 4 | AI root-cause and action recommendation | Analyses complaints to find likely root causes and suggests actions to authorities |
| 5 | Before-and-after resolution verification | Compares evidence photos to confirm that an issue was really resolved |

## Key Features

- **Voice-first, no-typing citizen flow** designed for illiterate and low-literacy users
- **Bilingual interface** in Tamil and English
- **Step-by-step voice chatbot** that guides the citizen through the complaint
- **Citizen login** with JWT-based authentication
- **NLP-based complaint classification** and duplicate detection
- **Complaint tracking** and **location-based reporting** with map support (Leaflet)
- **Admin dashboard** for managing and reviewing complaints
- **Mobile-first design** that works well on phones

## Tech Stack

| Layer | Technologies |
|-------|--------------|
| Frontend | React.js, Vite, TypeScript, Tailwind CSS, Leaflet |
| Backend | Node.js, Express.js |
| Authentication | JWT |
| Database | SQLite |
| NLP service (in progress) | Python, Flask |
| Planned integrations | Google Cloud Speech-to-Text, OpenCV / TensorFlow.js |

## System Flow

1. The citizen logs in and starts the voice chatbot.
2. The chatbot asks a short series of questions by voice (issue type, location, details) in Tamil or English.
3. The answers are converted into text and the complaint form is filled in automatically.
4. The NLP service classifies the complaint and checks it against existing complaints for duplicates.
5. The complaint is stored and becomes visible to administrators, along with its location on the map.
6. After the issue is fixed, before-and-after evidence is verified before the complaint is closed.

## Getting Started

> The commands below are the standard steps for a Node.js and Vite project. Adjust folder names and scripts to match this repository.

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- Python 3.9 or later (for the NLP service)
- A modern browser (Chrome recommended for voice input)

### Installation

```bash
# Clone the repository
git clone https://github.com/Dharshana-NEW/<repository-name>.git
cd <repository-name>

# Install dependencies
npm install

# Create a .env file with your own values (never commit this file)
# JWT_SECRET=<your-secret>

# Start the development server
npm run dev
```

Then open the local address shown in the terminal in your browser.

## Roadmap

- [x] Citizen login and JWT authentication
- [x] Step-by-step voice chatbot flow
- [x] NLP classification endpoint and duplicate detection
- [x] Basic admin page
- [ ] Tamil and English conversation AI
- [ ] Voice complaint status and help assistant
- [ ] AI root-cause analysis and action recommendations
- [ ] Before-and-after image verification
- [ ] Python/Flask NLP microservice
- [ ] Google Cloud Speech-to-Text for improved Tamil voice recognition

## Related Work

- **[OneTap Civic](https://github.com/Dharshana-NEW/OneTap-civic)**: the mini project that this system builds on

## Author

**Dharshana R**
Final-year B.E. Computer Science and Engineering, Avinashilingam Institute for Home Science and Higher Education, Coimbatore

[LinkedIn](https://linkedin.com/in/dharshanarajasekaran-47b5b02b1) | [GitHub](https://github.com/Dharshana-NEW)
