# PulseOS --- Claude Code Architecture & Build Specification

> Working name: **PulseOS**
>
> Purpose: Build an **agentic AI company execution platform** that
> connects work, people, meetings, documents, Jira, GitHub, QA, and
> eventually Sales/Marketing into one role-aware system.
>
> Primary UX principle: **A full dashboard/application with the
> simplicity of WhatsApp.**
>
> Primary AI principle: **Observe → Understand → Plan → Ask for approval
> when needed → Execute → Verify → Monitor → Follow up.**

------------------------------------------------------------------------

## 0. Instructions for Claude Code

You are acting as the principal architect and senior implementation
agent for this repository.

Before changing code:

1.  Inspect the entire repository.
2.  Read this file completely.
3.  Identify what already exists.
4.  Preserve working code.
5.  Create a short implementation plan.
6.  Work milestone-by-milestone.
7.  Do not attempt the entire platform in one change.
8.  Prefer a working vertical slice over broad unfinished functionality.
9.  Run typecheck, lint, tests, and build after meaningful changes.
10. Never fake a production integration. Use a clearly labeled mock/demo
    adapter when credentials are unavailable.
11. Never expose secrets to the browser or LLM.
12. Never let the LLM bypass authorization.
13. All tenant-scoped reads/writes must be verified server-side.
14. Important external writes must pass through the action policy and
    approval layer.
15. Keep `/docs` updated as architecture changes.

When asked to implement a feature, first identify:

-   affected domain entities
-   permission requirements
-   APIs/tools required
-   event(s) emitted
-   audit requirements
-   UI states
-   failure states
-   tests

------------------------------------------------------------------------

# 1. Product Vision

PulseOS is not another Jira clone and not a chat-only assistant.

It is an **AI execution layer for a company**.

Users interact through:

1.  role-specific dashboards
2.  projects/tasks/workspaces
3.  an intelligent attention inbox
4.  conversational AI
5.  file/video/meeting upload
6.  contextual action cards
7.  integrations such as Jira and GitHub

The system should answer four questions continuously:

-   **What happened?**
-   **Why does it matter?**
-   **What should happen next?**
-   **Who needs to act?**

The product should be understandable to a person who can use WhatsApp
even if that person does not understand Jira.

------------------------------------------------------------------------

# 2. MVP Roles

## 2.1 Owner / Admin / CTO

Needs organization-level visibility.

Capabilities:

-   organization health
-   project/release health
-   risks and blockers
-   team workload
-   overdue commitments
-   decisions requiring approval
-   AI company Q&A
-   integration administration
-   user/role management
-   audit visibility

Primary screen: **Command Center**.

The owner should not see hundreds of raw events. AI should reduce them
to decisions, risks, and relevant updates.

------------------------------------------------------------------------

## 2.2 Product Owner

Capabilities:

-   product requirements
-   backlog
-   priorities
-   acceptance criteria
-   feature requests
-   customer feedback
-   release scope
-   requirement-to-task traceability
-   convert meetings/documents into proposed work

------------------------------------------------------------------------

## 2.3 Project / Engineering Manager

Capabilities:

-   projects
-   assignments
-   dependencies
-   deadlines
-   blockers
-   team workload
-   follow-ups
-   sprint/release risks
-   approval of AI-proposed work
-   delivery summaries

------------------------------------------------------------------------

## 2.4 Developer

Primary question:

> What should I work on right now?

Capabilities:

-   personal focus
-   ordered work queue
-   task context
-   source requirement
-   meeting evidence
-   dependencies
-   blockers
-   GitHub branch/commit/PR state
-   review requests
-   AI teammate
-   explain why a task is prioritized

Do not use invasive monitoring or arbitrary productivity scoring.

------------------------------------------------------------------------

## 2.5 QA / Tester

Capabilities:

-   ready to test
-   testing
-   failed
-   retest
-   release readiness
-   acceptance criteria
-   AI-generated test suggestions
-   bug creation
-   screenshot/video evidence
-   linked requirement/task/PR

------------------------------------------------------------------------

## 2.6 Client / Product User

Architect for this role now, but keep MVP functionality limited.

Future capabilities:

-   submit bug/feedback
-   upload screenshot/video
-   track submitted requests
-   see customer-safe status

Never expose internal engineering details by default.

------------------------------------------------------------------------

# 3. Future Departments

Architecture must support future modules without major rewrite:

-   Sales
-   Marketing
-   Customer Success
-   Operations
-   HR

Future example:

Sales call → feature request → Product review → Jira work → GitHub → QA
→ release → Sales automatically notified.

Do **not** build full CRM or marketing automation in MVP.

------------------------------------------------------------------------

# 4. MVP Success Flow

The MVP is successful when this works end-to-end:

``` text
Manager uploads meeting/video/PDF
        ↓
AI processes source
        ↓
Requirements / bugs / tasks / decisions / commitments extracted
        ↓
Existing internal work + Jira searched for duplicates
        ↓
AI proposes work
        ↓
Manager reviews / approves
        ↓
Jira issue created or existing issue updated
        ↓
Developer sees prioritized task
        ↓
GitHub activity automatically correlates
        ↓
PR state updates work context
        ↓
QA receives ready-to-test work
        ↓
Manager dashboard reflects progress/risk
        ↓
AI can explain the complete chain with evidence
```

This vertical slice takes priority over breadth.

------------------------------------------------------------------------

# 5. Technology Stack

## 5.1 Frontend

Use:

-   Next.js App Router
-   React
-   TypeScript
-   Tailwind CSS
-   shadcn/ui
-   Lucide icons
-   responsive/PWA-friendly design

Avoid unnecessary UI frameworks.

------------------------------------------------------------------------

## 5.2 Backend

For MVP:

-   Node.js
-   TypeScript
-   Next.js route handlers/server-side services

Design boundaries so background workloads can later become separate
Cloud Run services.

Do not begin with unnecessary microservices.

------------------------------------------------------------------------

## 5.3 Google Cloud

Deployment target: **Google Cloud Platform**.

Use:

-   Cloud Run --- web/API and workers
-   Firestore --- MVP operational database
-   Cloud Storage --- files, PDFs, screenshots, recordings
-   Pub/Sub --- asynchronous events
-   Firebase Authentication / Identity Platform --- authentication
-   Secret Manager --- production secrets
-   Cloud Logging / Monitoring --- infrastructure observability
-   Artifact Registry --- Docker images
-   Cloud Build or GitHub Actions --- CI/CD

Avoid GKE for MVP.

------------------------------------------------------------------------

# 6. Data Architecture

## 6.1 Firestore First, Migration Friendly

Use Firestore for the MVP to minimize infrastructure cost.

However, business logic must not directly depend on Firestore.

Use repository interfaces.

Example:

``` ts
export interface WorkItemRepository {
  findById(ctx: TenantContext, id: string): Promise<WorkItem | null>;
  listByProject(ctx: TenantContext, projectId: string): Promise<WorkItem[]>;
  create(ctx: TenantContext, input: CreateWorkItemInput): Promise<WorkItem>;
  update(ctx: TenantContext, id: string, input: UpdateWorkItemInput): Promise<WorkItem>;
}
```

Implementation:

``` text
FirestoreWorkItemRepository
```

Future:

``` text
PostgresWorkItemRepository
```

Long-term production migration target:

-   Cloud SQL PostgreSQL
-   pgvector

Do not add PostgreSQL or a separate vector DB until justified.

------------------------------------------------------------------------

# 7. Multi-Tenancy

Mandatory from the first commit.

Every tenant-owned entity must contain:

``` ts
organizationId: string
```

Create a server-side context:

``` ts
type TenantContext = {
  userId: string;
  organizationId: string;
  membershipId: string;
  roles: Role[];
};
```

Rules:

-   Never trust `organizationId` supplied by the browser.
-   Resolve organization membership server-side.
-   Validate every repository query against tenant context.
-   Webhook integrations must map external installation/account →
    organization.
-   Storage paths must be tenant namespaced.
-   Audit records must include organization ID.

Suggested storage path:

``` text
organizations/{organizationId}/meetings/{meetingId}/source.mp4
```

------------------------------------------------------------------------

# 8. Authentication & Membership

Use Firebase Authentication / Identity Platform.

Support:

-   email/password
-   Google sign-in
-   organization invitations
-   organization membership

Core entities:

``` text
User
Organization
Membership
Role
Invitation
```

A user may eventually belong to multiple organizations.

------------------------------------------------------------------------

# 9. RBAC

Initial roles:

``` text
OWNER
PRODUCT_OWNER
MANAGER
DEVELOPER
QA
CLIENT
```

Implement explicit permissions rather than scattered role checks.

Example permissions:

``` text
organization.read
organization.manage
members.read
members.manage

project.read
project.create
project.manage

work.read
work.create
work.assign
work.change_priority
work.change_status

requirement.read
requirement.manage

jira.read
jira.write

github.read

meeting.upload
meeting.read

ai.query
ai.execute

approval.review
audit.read
```

Create:

``` ts
authorize(ctx, permission, resource?)
```

The LLM must never decide whether a user is authorized.

------------------------------------------------------------------------

# 10. Core Domain Model

Create domain entities independent from external providers.

Required:

``` text
Organization
User
Membership
Invitation
Department
Project
ProjectMember

WorkItem
WorkItemDependency
Requirement
AcceptanceCriterion
Release

Meeting
MeetingSegment
MeetingInsight
Commitment

Document
DocumentExtraction

Integration
IntegrationAccount
ExternalLink

JiraProjectMapping
JiraIssueSnapshot

GitHubRepository
GitHubEvent
PullRequestSnapshot

AgentRun
AgentStep
AgentAction
Approval
AuditLog

Notification
AttentionItem

UsageRecord
```

------------------------------------------------------------------------

# 11. WorkItem --- Central Execution Entity

Do not use JiraIssue as the main application entity.

``` ts
export type WorkItemType =
  | "TASK"
  | "BUG"
  | "FEATURE"
  | "REQUIREMENT"
  | "EPIC"
  | "FOLLOW_UP";

export type WorkItemStatus =
  | "BACKLOG"
  | "TODO"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "IN_REVIEW"
  | "READY_FOR_QA"
  | "TESTING"
  | "FAILED"
  | "DONE"
  | "CANCELLED";

export type Priority =
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "CRITICAL";

export interface WorkItem {
  id: string;
  organizationId: string;
  projectId: string;

  type: WorkItemType;
  title: string;
  description?: string;

  status: WorkItemStatus;
  priority: Priority;

  assigneeId?: string;
  reporterId?: string;

  dueAt?: string;

  source?: WorkSource;
  externalLinks: ExternalLink[];

  createdAt: string;
  updatedAt: string;
}
```

External links may point to:

-   Jira issue
-   GitHub PR
-   GitHub commit
-   meeting
-   document
-   client feedback

------------------------------------------------------------------------

# 12. Requirements & Evidence

A requirement should preserve its origin.

``` ts
interface Requirement {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  description: string;
  acceptanceCriteria: AcceptanceCriterion[];
  evidence: EvidenceReference[];
  status: string;
}
```

Evidence:

``` ts
interface EvidenceReference {
  sourceType: "MEETING" | "DOCUMENT" | "CHAT" | "CLIENT_FEEDBACK";
  sourceId: string;
  timestampStartSeconds?: number;
  timestampEndSeconds?: number;
  pageNumber?: number;
  summary?: string;
}
```

Users should be able to click:

> Why does this task exist?

and see its source.

------------------------------------------------------------------------

# 13. Commitments

Meetings contain more than tasks.

Track explicit commitments:

``` ts
interface Commitment {
  id: string;
  organizationId: string;
  projectId?: string;
  personId?: string;

  text: string;
  dueAt?: string;

  status: "OPEN" | "FULFILLED" | "AT_RISK" | "OVERDUE" | "CANCELLED";

  source: EvidenceReference;

  linkedWorkItemIds: string[];
}
```

Example:

> "Manish will finish refund API today."

AI can later compare commitment state with Jira/GitHub/work state.

------------------------------------------------------------------------

# 14. Firestore Collections

Suggested MVP collections:

``` text
organizations
users
memberships
invitations

departments
projects
projectMembers

workItems
workItemDependencies
requirements
releases

meetings
meetingSegments
meetingInsights
commitments

documents
documentExtractions

integrations
integrationAccounts
externalLinks

jiraProjectMappings
jiraIssueSnapshots

githubRepositories
githubEvents
pullRequestSnapshots

agentRuns
agentSteps
agentActions

approvals
auditLogs

notifications
attentionItems

usageRecords
```

Create required indexes intentionally.

Do not duplicate large transcripts into multiple documents.

------------------------------------------------------------------------

# 15. Cloud Storage

Use Cloud Storage for:

-   meeting recordings
-   audio
-   PDFs
-   DOCX files
-   screenshots
-   videos
-   generated artifacts

Store metadata in Firestore.

Validate:

-   MIME type
-   file size
-   extension
-   authorization

Do not rely only on client-side validation.

Use signed URLs or authenticated backend access.

------------------------------------------------------------------------

# 16. Event Architecture

Use Pub/Sub only for work that benefits from asynchronous processing.

Initial event names:

``` text
meeting.uploaded
meeting.transcribed
meeting.analyzed

document.uploaded
document.analyzed

work.proposed
work.created
work.updated
work.blocked

approval.requested
approval.resolved

jira.issue.created
jira.issue.updated

github.pr.opened
github.pr.updated
github.pr.merged

risk.detected
attention.created
```

Events should contain IDs, not huge source payloads.

Example:

``` ts
interface DomainEvent {
  id: string;
  type: string;
  organizationId: string;
  actorId?: string;
  entityId?: string;
  occurredAt: string;
  correlationId: string;
  payload: Record<string, unknown>;
}
```

Use idempotency keys for event consumers.

------------------------------------------------------------------------

# 17. AI Architecture

Do not build uncontrolled agent swarms.

Use a central **AI Orchestrator** with specialized capabilities/tools.

Logical architecture:

``` text
                         AI Orchestrator
                               │
      ┌────────────────────────┼─────────────────────────┐
      │                        │                         │
Requirement Intelligence   Work Intelligence      Risk Intelligence
      │                        │                         │
Meeting / Document Tools    Jira / Work Tools       GitHub / Work Tools
      │                        │                         │
      └────────────────────────┼─────────────────────────┘
                               │
                     Policy + Approval Layer
                               │
                         Execution Tools
```

MVP logical agents/modules:

1.  Orchestrator
2.  Meeting/Document Intelligence
3.  Requirement Agent
4.  Work/Assignment Agent
5.  Jira Agent
6.  GitHub Agent
7.  Risk Agent
8.  Developer Focus Agent
9.  QA Assistance Agent

They do not need separate services initially.

------------------------------------------------------------------------

# 18. Agent Execution Contract

Every agentic operation must follow:

``` text
OBSERVE
   ↓
UNDERSTAND
   ↓
PLAN
   ↓
AUTHORIZE
   ↓
POLICY CHECK
   ↓
APPROVAL IF REQUIRED
   ↓
EXECUTE
   ↓
VERIFY
   ↓
AUDIT
   ↓
FOLLOW UP
```

No external mutation should occur directly from generated prose.

------------------------------------------------------------------------

# 19. AI Model Abstraction

Do not bind the application to one model vendor.

Create a provider abstraction.

``` ts
interface AIModelProvider {
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;

  generateStructured<T>(
    input: StructuredGenerationInput<T>
  ): Promise<T>;

  streamText(input: GenerateTextInput): AsyncIterable<string>;
}
```

Potential providers:

-   OpenAI
-   Anthropic
-   Gemini

Choose one as the MVP default via configuration.

Use structured output and schemas for actionable data.

------------------------------------------------------------------------

# 20. Structured AI Output

Use Zod for all actionable AI output.

Example:

``` ts
const ProposedWorkItemSchema = z.object({
  type: z.enum(["TASK", "BUG", "FEATURE", "REQUIREMENT", "FOLLOW_UP"]),
  title: z.string().min(3),
  description: z.string(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  suggestedAssigneeId: z.string().nullable(),
  dueAt: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  evidence: z.array(
    z.object({
      sourceType: z.enum(["MEETING", "DOCUMENT", "CHAT", "CLIENT_FEEDBACK"]),
      sourceId: z.string(),
      timestampStartSeconds: z.number().optional(),
      timestampEndSeconds: z.number().optional(),
      pageNumber: z.number().optional()
    })
  )
});
```

Never parse critical actions from arbitrary prose.

------------------------------------------------------------------------

# 21. Agent Tools

Tools must be typed application functions.

Examples:

``` text
work.list
work.get
work.search
work.createProposal
work.updateProposal

team.getWorkload

project.getHealth

jira.searchIssues
jira.getIssue
jira.createIssue
jira.updateIssue
jira.assignIssue
jira.addComment
jira.transitionIssue

github.getRepositories
github.getPullRequests
github.getPullRequest
github.getReviews
github.getChecks

meeting.getTranscript
meeting.getEvidence

approval.request
approval.get

notification.create
```

The model must never receive a generic unrestricted HTTP tool.

------------------------------------------------------------------------

# 22. Action Policy Engine

Create a policy layer separate from the model.

Action modes:

``` text
SUGGEST
ASSISTED
AUTONOMOUS
```

Organization-level configuration should determine allowed behavior.

Initial policy:

### Automatically allowed

-   read internal work
-   read Jira
-   read GitHub
-   summarize
-   classify
-   extract requirements
-   identify risks
-   prepare proposed tasks
-   generate test suggestions

### Approval required

-   create Jira issue
-   update important Jira fields
-   assign/reassign people
-   change priority to/from critical
-   change deadline
-   move sprint/release
-   send external communication

### Forbidden automatically

-   delete Jira issues
-   delete projects
-   remove users
-   change permissions
-   merge production PRs
-   deploy production
-   expose secrets

------------------------------------------------------------------------

# 23. Approval Model

``` ts
interface Approval {
  id: string;
  organizationId: string;

  actionType: string;
  requestedByAgent: string;

  targetType: string;
  targetId?: string;

  payload: unknown;

  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";

  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}
```

Approval execution must be idempotent.

------------------------------------------------------------------------

# 24. Audit Architecture

Audit every important action.

Record:

``` text
organizationId
userId
agentRunId
agentName
actionType
targetType
targetId
toolName
approvalId
result
timestamp
correlationId
```

Do not store secrets or raw OAuth credentials.

Users with permission should be able to inspect:

``` text
AI detected requirement
→ AI proposed Jira task
→ Manager approved
→ Jira task created
→ Developer assigned
```

------------------------------------------------------------------------

# 25. Agent Run Tracking

Store:

``` text
agent name
model/provider
prompt version
input references
tools called
structured result
approval state
execution result
latency
token usage
estimated model cost
errors
```

This is essential for debugging agent behavior.

------------------------------------------------------------------------

# 26. Jira Integration

Use official Jira Cloud APIs and OAuth.

Create provider-independent application interfaces.

``` ts
interface JiraService {
  searchIssues(ctx: TenantContext, query: JiraSearchInput): Promise<JiraIssue[]>;
  getIssue(ctx: TenantContext, key: string): Promise<JiraIssue>;
  createIssue(ctx: TenantContext, input: JiraCreateIssueInput): Promise<JiraIssue>;
  updateIssue(ctx: TenantContext, key: string, input: JiraUpdateIssueInput): Promise<JiraIssue>;
  assignIssue(ctx: TenantContext, key: string, accountId: string): Promise<void>;
  addComment(ctx: TenantContext, key: string, body: string): Promise<void>;
  transitionIssue(ctx: TenantContext, key: string, transitionId: string): Promise<void>;
}
```

Requirements:

-   encrypted token storage
-   refresh token handling
-   organization mapping
-   scopes documented
-   errors normalized
-   rate limits handled
-   retries only when safe
-   audit external writes

------------------------------------------------------------------------

# 27. Duplicate Detection

Before creating a new task:

1.  search internal WorkItems
2.  search mapped Jira project
3.  compare title/description/requirement context
4.  return possible matches
5.  allow user to update existing or create new

MVP may use:

-   deterministic keyword/title similarity
-   AI semantic comparison on small candidate sets

Do not require a vector DB for V1.

Result example:

``` text
Possible duplicate

JHAX-382 — Partial Refund Support
Confidence: High

[Update Existing]
[Create New]
```

------------------------------------------------------------------------

# 28. GitHub Integration

Use a GitHub App rather than collecting developer passwords/tokens.

Support:

-   installation
-   repository selection
-   webhook events
-   commits
-   branches
-   pull requests
-   reviews
-   checks

``` ts
interface GitHubService {
  listRepositories(ctx: TenantContext): Promise<Repository[]>;
  listPullRequests(ctx: TenantContext, repositoryId: string): Promise<PullRequest[]>;
  getPullRequest(ctx: TenantContext, repositoryId: string, number: number): Promise<PullRequest>;
  getReviews(ctx: TenantContext, repositoryId: string, number: number): Promise<Review[]>;
  getChecks(ctx: TenantContext, repositoryId: string, ref: string): Promise<CheckRun[]>;
}
```

Verify GitHub webhook signatures.

------------------------------------------------------------------------

# 29. Jira ↔ GitHub Correlation

Use:

-   Jira key in branch name
-   Jira key in commit message
-   Jira key in PR title/body
-   manual mapping
-   AI suggestion when ambiguous

Examples:

``` text
feature/JHAX-482-refund
JHAX-482 Handle partial refund validation
JHAX-482 - Refund processing
```

Persist mappings in `ExternalLink`.

------------------------------------------------------------------------

# 30. Delivery Signals

Initial deterministic rules:

``` text
WorkItem IN_PROGRESS
+ due soon
+ no meaningful GitHub signal
→ AT_RISK
```

``` text
PR open
+ checks passed
+ review pending beyond threshold
→ REVIEW_WAITING
```

``` text
PR merged
+ WorkItem still IN_PROGRESS
→ SUGGEST_READY_FOR_QA
```

``` text
READY_FOR_QA
+ no QA owner
→ QA_ASSIGNMENT_NEEDED
```

``` text
BLOCKED
+ blocker age > threshold
→ ESCALATION_NEEDED
```

AI explains signals; deterministic code should calculate core facts.

------------------------------------------------------------------------

# 31. Meeting Processing

Supported MVP uploads:

-   MP4
-   MOV
-   MP3
-   WAV

Pipeline:

``` text
Upload
  ↓
Cloud Storage
  ↓
meeting.uploaded
  ↓
Transcription worker
  ↓
Transcript + timestamped segments
  ↓
meeting.transcribed
  ↓
Meeting Intelligence
  ↓
Extract:
  - requirements
  - tasks
  - bugs
  - decisions
  - commitments
  - deadlines
  - blockers
  - people
  ↓
Duplicate search
  ↓
Proposals
  ↓
Manager approval
```

Transcription provider must be abstracted.

------------------------------------------------------------------------

# 32. Document Processing

MVP:

-   PDF
-   TXT
-   images
-   DOCX if practical

Extract:

-   summary
-   requirements
-   actions
-   decisions
-   risks
-   bugs
-   suggested project
-   evidence/page references

Store source in Cloud Storage and extraction metadata in Firestore.

------------------------------------------------------------------------

# 33. Role-Aware UX

The same data must produce different experiences.

## Admin / Owner --- Command Center

Primary navigation:

``` text
Command Center
AI
Projects
Team
Risks
Releases
Reports
Integrations
Settings
```

Primary page answers:

-   What needs my decision?
-   What is at risk?
-   What is blocked?
-   Which projects matter?
-   Who is overloaded?
-   What changed today?

AI should reduce noise.

Example hero:

``` text
Two decisions need you.
Everything else is moving.
```

Sections:

-   AI Decision Queue
-   Execution Health
-   Project Risk
-   Team Pulse
-   Attention Inbox
-   Ask the Company

------------------------------------------------------------------------

# 34. Developer UX --- Focus Cockpit

Primary navigation:

``` text
My Focus
My Work
Pull Requests
Blockers
Projects
Ask AI
Team
Preferences
```

Hero:

``` text
YOUR #1 FOCUS RIGHT NOW

JHAX-482 — Refund Processing
Critical · Due today · QA waiting
```

Explain priority:

``` text
Production issue
Customer affected
Blocks QA
Due today
```

Developer must not need to inspect multiple boards to decide what to do.

Sections:

-   Current Focus
-   Ordered Day
-   Work Memory
-   Relevant Requirement
-   Meeting Evidence
-   Code Signals
-   PR/Review State
-   My AI Teammate

------------------------------------------------------------------------

# 35. QA UX

Navigation:

``` text
Ready to Test
Testing
Failed
Retest
Release Ready
Ask AI
```

Task view includes:

-   requirement
-   acceptance criteria
-   source evidence
-   implementation/PR context
-   suggested tests
-   test notes
-   bug creation

AI assists; QA remains the decision-maker.

------------------------------------------------------------------------

# 36. Product Owner UX

Navigation:

``` text
Overview
Requirements
Backlog
Feedback
Releases
Decisions
AI
```

Key experience:

Meeting/document/client feedback → structured requirement proposal →
acceptance criteria → work proposal.

------------------------------------------------------------------------

# 37. Universal AI

AI available as:

-   dedicated page
-   contextual drawer
-   project assistant
-   task assistant
-   role-specific home assistant

Examples:

``` text
What should I work on?
What is delayed?
What needs my approval?
Why is Payment Release at risk?
Who is overloaded?
What did we decide about refunds?
Create tasks from today's meeting.
Which PRs need attention?
What's blocking QA?
```

AI answers should prefer:

-   concise explanation
-   evidence
-   actionable cards
-   next action

over long prose.

------------------------------------------------------------------------

# 38. Global "Drop Work" Interaction

Create a highly visible action:

``` text
+ Drop Work
```

Accept:

-   task text
-   voice note
-   PDF
-   screenshot
-   meeting
-   video
-   document

User should be able to say:

> Create whatever work is required from this.

System must still review policy and approval requirements.

------------------------------------------------------------------------

# 39. Attention Inbox

Not a normal notification feed.

Three sections:

``` text
NEEDS ACTION
WAITING
FYI
```

Examples:

``` text
NEEDS ACTION
Payment Release — 2 developers blocked
[Resolve]

WAITING
PR #482 — review pending 19h
[Open]

FYI
12 tasks completed today
```

Deduplicate low-value notifications.

------------------------------------------------------------------------

# 40. Risk Engine

Risk is not only AI.

Build a deterministic signal layer first.

Inputs:

-   due date
-   task status
-   dependency status
-   blocker age
-   PR state
-   review wait
-   QA wait
-   commitment due date
-   release date
-   workload

Then AI can summarize/explain.

Never claim certainty beyond available data.

------------------------------------------------------------------------

# 41. Developer Priority Engine

Create a priority score internally from explainable factors, but do not
expose an arbitrary employee score.

Possible factors:

-   criticality
-   due date
-   dependency impact
-   customer impact
-   production impact
-   release impact
-   QA blocking
-   manager priority
-   current work state

Output:

``` ts
interface WorkRecommendation {
  workItemId: string;
  rank: number;
  reasons: string[];
}
```

UI shows reasons, not opaque score.

------------------------------------------------------------------------

# 42. Team Workload

Use meaningful workload indicators:

-   number of active items
-   estimated work if available
-   blockers
-   commitments
-   review requests
-   due dates

Do not use:

-   keyboard tracking
-   mouse tracking
-   screen capture
-   webcam
-   online-presence scoring

------------------------------------------------------------------------

# 43. Notifications

Create notification preferences by:

-   role
-   project
-   severity
-   event type

MVP channels:

-   in-app

Future:

-   email
-   Teams
-   Slack
-   WhatsApp

Do not build WhatsApp in MVP, but keep `NotificationChannel` extensible.

------------------------------------------------------------------------

# 44. Sales & Marketing Future Architecture

Do not implement now.

Future entities:

``` text
Lead
Opportunity
Account
SalesActivity
Campaign
ContentItem
MarketingTask
```

Important future cross-functional flow:

``` text
Sales meeting
   ↓
AI identifies repeated feature request
   ↓
Product Owner receives signal
   ↓
Requirement approved
   ↓
Engineering executes
   ↓
QA validates
   ↓
Release completes
   ↓
Sales notified automatically
   ↓
Customer follow-up
```

Keep domain modules separated enough to support this.

------------------------------------------------------------------------

# 45. UI Principles

The UI must not look like another generic admin template.

Principles:

-   clear hierarchy
-   minimal cognitive load
-   contextual AI
-   human language
-   strong "what matters now" presentation
-   role-aware information density
-   evidence available on demand
-   dashboards + conversation
-   action cards
-   responsive design

Avoid:

-   dozens of tiny KPI cards
-   excessive charts
-   raw Jira terminology everywhere
-   dense enterprise forms on primary flows
-   meaningless AI gradients as the entire identity

The application should feel like a **live execution system**, not a
reporting dashboard.

------------------------------------------------------------------------

# 46. Main Navigation Architecture

Desktop:

``` text
Role-aware sidebar
        +
Main workspace
        +
Contextual AI drawer
```

Mobile:

``` text
Home
Work
AI
Attention
More
```

------------------------------------------------------------------------

# 47. API / Service Layers

Recommended layers:

``` text
UI
 ↓
Route / Server Action
 ↓
Authentication
 ↓
Tenant Context
 ↓
Authorization
 ↓
Application Service
 ↓
Domain Logic
 ↓
Repository / Integration Port
 ↓
Firestore / Jira / GitHub / Storage
```

Do not call Firestore/Jira/GitHub directly from React components.

------------------------------------------------------------------------

# 48. Repository Layout

Use a modular monorepo-style layout.

``` text
/apps
  /web

/packages
  /domain
  /application
  /database
  /auth
  /ai
  /integrations
    /jira
    /github
  /events
  /storage
  /ui
  /validation
  /observability
  /shared

/workers
  /meeting-processing
  /document-processing
  /event-processing

/docs
```

If a simpler structure is more appropriate for the existing repository,
preserve it while maintaining these boundaries.

------------------------------------------------------------------------

# 49. Error Handling

Normalize application errors.

Categories:

``` text
AUTHENTICATION_ERROR
AUTHORIZATION_ERROR
VALIDATION_ERROR
NOT_FOUND
CONFLICT
RATE_LIMITED
EXTERNAL_PROVIDER_ERROR
AI_OUTPUT_INVALID
APPROVAL_REQUIRED
INTERNAL_ERROR
```

User-facing errors must be understandable.

Example:

> Jira could not assign this issue because the selected user does not
> have access to the Jira project.

Do not expose provider stack traces to users.

------------------------------------------------------------------------

# 50. Idempotency

Required for:

-   webhook processing
-   Pub/Sub consumers
-   Jira creation after approval
-   retryable agent actions
-   notification generation

Never create duplicate Jira issues because a worker retried.

------------------------------------------------------------------------

# 51. Observability

Structured logs should include when applicable:

``` text
requestId
correlationId
organizationId
userId
projectId
workItemId
agentRunId
eventId
toolName
durationMs
success
errorCode
```

Never log:

-   OAuth access tokens
-   refresh tokens
-   API keys
-   raw passwords
-   GitHub private keys

------------------------------------------------------------------------

# 52. Security Requirements

Mandatory:

-   server-side authorization
-   strict tenant isolation
-   Firebase token validation
-   OAuth state validation
-   webhook signature validation
-   secret management
-   upload MIME/size validation
-   rate limiting
-   safe redirect handling
-   schema validation
-   output encoding
-   no arbitrary AI HTTP access
-   no secrets in model prompts
-   no secrets in client bundles
-   no cross-tenant semantic search
-   audit important writes

------------------------------------------------------------------------

# 53. Integration Secret Storage

Create a secure abstraction:

``` ts
interface SecretStore {
  get(ref: string): Promise<string>;
  set(ref: string, value: string): Promise<void>;
  delete(ref: string): Promise<void>;
}
```

Local development may use environment variables/emulator-safe storage.

Production target: Google Secret Manager.

Firestore should store only secret references where possible.

------------------------------------------------------------------------

# 54. Usage Tracking

Track per organization:

``` text
AI requests
input tokens
output tokens
agent runs
tool calls
meeting minutes processed
documents processed
storage bytes
```

Do not implement billing in MVP.

This data will support future plans and cost controls.

------------------------------------------------------------------------

# 55. Cost Controls

MVP should aim for very low infrastructure cost.

Avoid:

-   GKE
-   always-on worker fleets
-   dedicated vector DB
-   unnecessary Redis
-   unnecessary Temporal
-   large context sent to LLM every turn

Use:

-   Cloud Run scale-to-zero
-   Firestore
-   Cloud Storage
-   Pub/Sub
-   selective AI context
-   structured summaries
-   model routing later

------------------------------------------------------------------------

# 56. AI Context Strategy

Do not dump the entire organization into prompts.

Build context retrieval in layers:

1.  current user/role
2.  current project/task
3.  directly linked evidence
4.  relevant recent work
5.  external provider data only when required

Use summaries for large meetings/documents.

Keep provenance references.

------------------------------------------------------------------------

# 57. Prompt Management

Do not scatter system prompts throughout code.

Create versioned prompt modules:

``` text
/packages/ai/prompts/
  orchestrator.v1.ts
  meeting-extraction.v1.ts
  requirement-extraction.v1.ts
  risk-explanation.v1.ts
  developer-focus.v1.ts
  qa-test-suggestions.v1.ts
```

Record prompt version in `AgentRun`.

------------------------------------------------------------------------

# 58. Testing Strategy

## Unit tests

Required for:

-   permission engine
-   tenant isolation helpers
-   risk rules
-   priority engine
-   action policy
-   duplicate candidate logic
-   domain state transitions

## Integration tests

Required for:

-   Firestore repositories
-   Storage abstraction
-   Jira adapter
-   GitHub adapter
-   webhook validation
-   approval execution

Use mocks/emulators where appropriate.

## E2E

Core MVP scenario:

``` text
login
→ create/select organization
→ create project
→ upload meeting
→ process extraction
→ review proposed work
→ approve
→ create mocked/real Jira issue
→ developer sees task
→ GitHub event updates task
→ QA receives item
→ manager dashboard changes
```

------------------------------------------------------------------------

# 59. Demo Data

Create a demo organization.

``` text
Organization: Acme Software

Project: Payment Platform

Users:
Owner — Alex
Product Owner — Sara
Manager — Neha
Developer — Manish
Developer — Rahul
QA — Priya
```

Seed:

-   critical task
-   blocked task
-   PR waiting
-   QA-ready task
-   completed tasks
-   one release
-   one meeting
-   one commitment
-   one AI recommendation

Demo mode must be clearly labeled.

------------------------------------------------------------------------

# 60. CI/CD

Repository hosted on GitHub.

Recommended:

``` text
GitHub
  ↓
CI
  - install
  - lint
  - typecheck
  - test
  - build
  ↓
Docker image
  ↓
Artifact Registry
  ↓
Cloud Run
```

Production deployment must require an explicit controlled step.

Do not allow an AI coding agent to deploy production without
authorization.

------------------------------------------------------------------------

# 61. Docker / Cloud Run

Application must:

-   listen on `$PORT`
-   be stateless
-   use Cloud Storage for durable files
-   use Firestore for durable operational state
-   avoid local disk assumptions
-   handle SIGTERM cleanly
-   expose health endpoint

Create:

``` text
Dockerfile
.dockerignore
```

------------------------------------------------------------------------

# 62. Environment Variables

Create `.env.example`.

Categories:

``` text
APP
FIREBASE
GOOGLE_CLOUD
FIRESTORE
CLOUD_STORAGE
PUBSUB
AI_PROVIDER
JIRA
GITHUB
OBSERVABILITY
```

Never commit real values.

------------------------------------------------------------------------

# 63. Documentation

Maintain:

``` text
README.md

/docs/architecture.md
/docs/domain-model.md
/docs/security.md
/docs/rbac.md
/docs/agent-system.md
/docs/action-policy.md
/docs/jira.md
/docs/github.md
/docs/meeting-processing.md
/docs/gcp-deployment.md
/docs/testing.md
```

This file is the product-level source of truth; detailed implementation
decisions belong in `/docs`.

------------------------------------------------------------------------

# 64. Development Milestones

## Milestone 0 --- Foundation

-   inspect repository
-   architecture docs
-   environment validation
-   lint/typecheck/test setup
-   Docker skeleton

Exit condition: clean project foundation.

------------------------------------------------------------------------

## Milestone 1 --- Identity & Tenancy

Build:

-   Firebase Auth
-   Organization
-   Membership
-   Invitations
-   RBAC
-   TenantContext
-   authorization helpers

Exit condition: cross-tenant access tests pass.

------------------------------------------------------------------------

## Milestone 2 --- Core Work System

Build:

-   Projects
-   WorkItems
-   Requirements
-   Team
-   basic status transitions
-   role-aware navigation
-   seed/demo data

Exit condition: Owner and Developer see different working dashboards.

------------------------------------------------------------------------

## Milestone 3 --- Admin / Owner Command Center

Build:

-   execution health
-   needs-decision queue
-   blocked work
-   project health
-   team pulse
-   attention inbox

Use deterministic mock/seed signals initially.

------------------------------------------------------------------------

## Milestone 4 --- Developer Focus Cockpit

Build:

-   #1 focus
-   ordered work
-   why-this-first explanation
-   blockers
-   requirement/source evidence
-   code-signal placeholder
-   AI teammate UI

------------------------------------------------------------------------

## Milestone 5 --- AI Foundation

Build:

-   model provider abstraction
-   structured generation
-   prompt registry
-   AgentRun
-   tool registry
-   orchestrator
-   action policy
-   approvals
-   audit

Initial tools:

``` text
project.list
project.get
work.list
work.get
work.search
work.createProposal
team.getWorkload
risk.list
```

No uncontrolled external writes.

------------------------------------------------------------------------

## Milestone 6 --- Jira

Build:

-   OAuth
-   connection screen
-   project mapping
-   search
-   read
-   create
-   update
-   assign
-   comment
-   transition
-   approval-controlled writes
-   snapshots
-   error handling

------------------------------------------------------------------------

## Milestone 7 --- GitHub

Build:

-   GitHub App
-   installation mapping
-   repository mapping
-   webhook validation
-   PR/commit/review/check ingestion
-   Jira/work correlation

------------------------------------------------------------------------

## Milestone 8 --- Document Upload

Build:

-   Cloud Storage upload
-   PDF processing
-   structured extraction
-   evidence references
-   proposed work
-   duplicate detection
-   approval

------------------------------------------------------------------------

## Milestone 9 --- Meeting Intelligence

Build:

-   video/audio upload
-   asynchronous processing
-   transcription abstraction
-   timestamped segments
-   tasks
-   requirements
-   decisions
-   commitments
-   blockers
-   evidence
-   proposed Jira actions

------------------------------------------------------------------------

## Milestone 10 --- Risk + Focus Intelligence

Build:

-   deterministic risk rules
-   developer priority engine
-   commitment monitoring
-   AI explanations
-   attention creation

------------------------------------------------------------------------

## Milestone 11 --- QA

Build:

-   Ready to Test
-   Testing
-   Failed
-   Retest
-   Release Ready
-   test suggestions
-   linked bug proposal
-   evidence attachments

------------------------------------------------------------------------

## Milestone 12 --- Production Hardening

Build:

-   security review
-   tenant tests
-   retries/idempotency
-   rate limiting
-   observability
-   usage tracking
-   Cloud Run deployment
-   CI/CD
-   documentation
-   backup/export strategy

------------------------------------------------------------------------

# 65. Coding-Agent Development Workflow

This repository itself should be friendly to coding agents such as
Claude Code.

Preferred development loop:

``` text
Product requirement
      ↓
Planning
      ↓
Small GitHub issue/task
      ↓
Coding agent
      ↓
Tests
      ↓
Review
      ↓
PR
      ↓
Human approval for important changes
      ↓
Merge
```

Do not ask one coding agent to rewrite the entire product.

Each coding task should contain:

``` text
Goal
Context
Scope
Out of scope
Acceptance criteria
Relevant files
Security considerations
Tests required
```

------------------------------------------------------------------------

# 66. Claude Code Task Protocol

For every implementation task:

### Step 1 --- Inspect

-   inspect relevant files
-   inspect existing types/services/tests
-   identify reusable components

### Step 2 --- Plan

Return a concise plan before large changes.

### Step 3 --- Implement

Keep the change scoped.

### Step 4 --- Verify

Run:

``` bash
npm run lint
npm run typecheck
npm test
npm run build
```

Use repository-specific equivalents if scripts differ.

### Step 5 --- Review

Self-review for:

-   tenant isolation
-   authorization
-   secrets
-   error handling
-   race conditions
-   idempotency
-   TypeScript safety
-   tests
-   UX states

### Step 6 --- Report

Summarize:

-   what changed
-   files changed
-   tests run
-   known limitations
-   next recommended task

------------------------------------------------------------------------

# 67. Rules for Coding Agents

Coding agents MUST NOT:

-   invent API credentials
-   commit secrets
-   disable auth to make tests pass
-   weaken tenant checks
-   bypass approval logic
-   silently replace real integration with fake data
-   perform production deployment without explicit authorization
-   merge production code automatically
-   delete data without explicit task scope
-   introduce new infrastructure without justification
-   add packages when existing dependencies solve the problem

Coding agents SHOULD:

-   reuse existing architecture
-   make small commits
-   add tests with features
-   update docs
-   preserve backward compatibility where reasonable
-   explain assumptions

------------------------------------------------------------------------

# 68. Human Approval Gates for Development

Require human review before merging changes affecting:

-   authentication
-   authorization
-   multi-tenancy
-   OAuth
-   secrets
-   external write permissions
-   production deployment
-   database migrations
-   destructive operations
-   billing
-   agent autonomy policy

------------------------------------------------------------------------

# 69. Definition of Done

A feature is not done because the UI renders.

It is done when:

-   acceptance criteria pass
-   authorization is enforced
-   tenant isolation is preserved
-   validation exists
-   error state exists
-   loading state exists
-   audit exists if needed
-   tests exist
-   build passes
-   docs updated if architecture changed
-   no secret/security regression introduced

------------------------------------------------------------------------

# 70. MVP Non-Goals

Do not build yet:

-   GKE/Kubernetes
-   full microservice decomposition
-   Temporal
-   dedicated vector database
-   Pinecone
-   Redis unless a real need appears
-   native mobile app
-   WhatsApp integration
-   Teams integration
-   Slack integration
-   payroll
-   HR platform
-   accounting
-   full CRM
-   full marketing suite
-   autonomous production deployments
-   autonomous code merging
-   employee surveillance

------------------------------------------------------------------------

# 71. Long-Term Architecture Direction

After product validation:

``` text
Frontend / Mobile
        ↓
API Gateway / BFF
        ↓
Application Services
        ↓
Agent Orchestrator
        ↓
Workflow / Event Layer
        ↓
Domain Services
        ↓
PostgreSQL + pgvector
        ↓
Integration Platform
```

Potential future additions only when justified:

-   Cloud SQL PostgreSQL + pgvector
-   Redis
-   durable workflow engine
-   dedicated search/indexing
-   enterprise SSO
-   SCIM
-   Teams/Slack/WhatsApp
-   Sales/Marketing modules
-   mobile app
-   advanced analytics

------------------------------------------------------------------------

# 72. Product North Star

Do not optimize for "number of AI features."

Optimize for:

> **How quickly can a person understand what matters and cause the
> correct work to happen?**

For the Owner:

> "What needs me?"

For the Manager:

> "What is at risk and how do I recover it?"

For the Product Owner:

> "What should become product work?"

For the Developer:

> "What should I do now, and why?"

For QA:

> "What is ready, what should I verify, and what failed?"

The system should connect evidence → decision → work → code → QA →
outcome.

------------------------------------------------------------------------

# 73. First Claude Code Execution Request

After reading this architecture, do **not** immediately implement all
milestones.

Perform the following first:

1.  Inspect the repository.
2.  Produce a current-state architecture map.
3.  Compare existing implementation with this specification.
4.  Identify missing foundation pieces.
5.  Propose the first 5--10 GitHub-sized implementation tasks.
6.  Identify security/tenancy risks.
7.  Recommend the smallest vertical slice that can demonstrate:
    -   Owner dashboard
    -   Developer focus
    -   AI query
    -   WorkItem
    -   approval
    -   mocked Jira/GitHub
8.  Wait for confirmation before making broad architectural changes
    unless the user explicitly asks you to proceed automatically.

The goal is to build PulseOS incrementally as a **reliable agentic
execution platform**, not a demo that only looks intelligent.

------------------------------------------------------------------------

# 74. AI Workforce: Agent & Skill Definitions

Milestone 13. This section is additive — it does not change §17-25 (AI
Architecture, the Agent Execution Contract, the Action Policy Engine,
Approval Model, Audit Architecture, Agent Run Tracking), it governs *which
configuration* an `AgentRun` executes under. An `AgentDefinition` is a
governed, versioned *configuration record* — name, instructions, assigned
skills, permissions, budget — not a new execution engine. Every
`AgentRun` an active definition eventually produces (Milestone 14+) still
goes through the same §18 contract, the same `classifyAction` policy
engine, and the same `Approval`/`AuditLogEntry` machinery every other
agent path in this system already uses. Milestone 13 itself builds no new
execution path at all — see "Explicitly out of scope" in the milestone
file.

## Lifecycle

``` text
DRAFT ──▶ TESTING ──▶ ACTIVE ──▶ PAUSED ──▶ ACTIVE
  │          │           │          │
  ▼          ▼           ▼          ▼
RETIRED   RETIRED     RETIRED    RETIRED
```

`RETIRED` is terminal — deliberately, unlike `WorkItem`'s reopenable
`CANCELLED`. Retiring a governed employee configuration is a considered
decommission, not a status a workflow accidentally lands on; the way back
is a new version, not an "unretire."

Only `ACTIVE` definitions may be assigned work (Milestone 14+). Only an
actor holding `agent.manage` may change status; the transition itself,
like every `WorkItem` transition, is enforced server-side against a fixed
table — the UI offering a control is never what makes a transition legal.

## AgentDefinition

``` ts
interface AgentDefinition {
  id: string;
  organizationId: string;
  name: string;
  /** Which seed template this started from, if any — informational only, never re-validated against the template later. */
  roleTemplate: string | null;
  version: number;
  status: "DRAFT" | "TESTING" | "ACTIVE" | "PAUSED" | "RETIRED";
  instructions: string;
  skillIds: string[];
  /** Must be a subset of the creating/editing actor's own effective permissions (§9) — checked at every edit and re-checked at activation, never just at creation. */
  permissions: Permission[];
  knowledgeScope: { projectIds: string[] };
  /** Providers this definition needs connected org-wide before it may activate — the union of its own plus every assigned skill's. `IntegrationProvider` widened from JIRA/GITHUB to 8 values at Milestone 18 (§79); this field tracks that widened type, not a fixed two-value union. */
  requiredConnectors: IntegrationProvider[];
  budget: { maxRequestsPerDay: number | null; maxCostUsdPerMonth: number | null };
  /** The human who owns/supervises this employee — distinct from `createdByUserId`, which never changes. */
  managerId: string | null;
  modelProvider: string;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}
```

## SkillDefinition

A skill is a *reference* to a capability this system already knows how to
execute safely — the fixed, typed tool/action surface from §21/§22 — not
an arbitrary new one a definition can invent. When a skill binds to an
`actionType`, its `approvalPolicy` is meant to track
`classifyAction(actionType)` exactly, never looser — every seed template
(below) is constructed to already satisfy this. `@pulseos/domain` cannot
depend on `@pulseos/ai` (the dependency runs the other way, and `@pulseos/ai`
already depends on `@pulseos/application`, so `@pulseos/application` cannot
either), so Milestone 13 does not yet enforce this cross-package at
runtime — nothing in this milestone *executes* a skill. Milestone 14, which
actually binds a skill to a real assignment, is where that enforcement must
live, and should refuse to plan an assignment for a skill whose
`approvalPolicy` has drifted looser than its `actionType`'s real
classification.

``` ts
interface SkillDefinition {
  id: string;
  organizationId: string;
  name: string;
  version: number;
  /** The existing Action Policy Engine's action, when this skill maps to one — null for a read-only/informational skill with no policy-gated action. */
  actionType: string | null;
  description: string;
  requiredConnectors: IntegrationProvider[];
  riskCategory: "READ_ONLY" | "WRITE_INTERNAL" | "WRITE_EXTERNAL";
  approvalPolicy: "AUTO_ALLOWED" | "REQUIRES_APPROVAL" | "FORBIDDEN";
  costEstimate: string | null;
  /** Real scoring is Milestone 20's evaluation framework; MVP default is UNEVALUATED, displayed honestly, never implied as tested. */
  evaluationStatus: "UNEVALUATED" | "PASSING" | "FAILING";
  createdAt: Date;
  updatedAt: Date;
}
```

## Activation validation

An `AgentDefinition` may move to `ACTIVE` only when every one of these
holds; the first failure is returned, naming exactly what's missing:

1. Every `skillIds` entry exists, belongs to this organization.
2. Every permission in `permissions` is held by the activating actor
   (`permissionsForRoles`, §9) — an actor cannot grant an employee a
   permission they do not themselves have.
3. Every connector in `requiredConnectors` (the definition's own, plus
   every assigned skill's) has a connected `IntegrationAccount` for this
   organization.
4. `budget` fields, when set, are non-negative.

This is deliberately a *configuration* validity check, not a capability
guarantee — it proves the definition is coherent and within the actor's
own authority, not that its instructions will produce good outcomes
(that's Milestone 20's evaluation framework).

## Seed templates

Shipped as static, versioned template definitions in code (same idea as
`.env.example`'s categories or the demo org's seed data) — never
persisted directly, never organization-scoped until a user actually
instantiates one via "Hire AI Employee" (Milestone 19) or the minimal
Milestone 13 admin view: Product Owner, Delivery Manager, Developer
Support, QA, Meeting Analyst, Jira Operations, Release Readiness. A
template pre-fills `AgentDefinition`/`SkillDefinition` fields; it is a
starting point, not a magic role the system special-cases at runtime.

## Permissions

Two new entries in §9's vocabulary, following the same pattern
`meeting.upload` already does — reused rather than special-cased:

``` text
agent.read     — view AgentDefinition/SkillDefinition records
agent.manage   — create, edit, activate, pause, retire; manage skills
```

Granted to `OWNER`/`MANAGER`/`PRODUCT_OWNER` (`agent.manage`) and to every
*internal* role — `OWNER`/`MANAGER`/`PRODUCT_OWNER`/`DEVELOPER`/`QA`
(`agent.read`) — an employee's assignments are visible context for the
same roles that already see work. `CLIENT` gets neither: it is externally
facing (§2.6) and already excluded from the member list and integration
data; agent instructions, permissions, and budget are exactly the kind of
internal execution detail that exclusion protects.

------------------------------------------------------------------------

# 75. AI COO: Goal Planning and Delegation

Milestone 14. Planning does not execute anything — a proposed, even an
approved, `TaskPlan` is still just data until Milestone 15's durable
runtime actually runs an assignment. "Persisted assignments after
approval" means a real internal `WorkItem` exists and names which
`AgentDefinition`/human it is assigned to, not that anything has been
attempted yet.

## Data shape — three real collections, not eight

The milestone scope lists `Goal`, `TaskPlan`, `PlannedTask`,
`TaskDependency`, `AgentAssignment`, `VerificationCriterion`,
`VerificationResult`, and `Escalation`. Three of those become their own
top-level, independently-queried collections; the rest are embedded value
objects on their parent, the same choice this codebase already made for
`AgentStep`/`AgentAction` on `AgentRun` and `MeetingSegment` on `Meeting`
(§14: "do not duplicate large transcripts into multiple documents" — the
same reasoning applies to a plan's tasks, which are never read or written
independent of their plan):

``` ts
interface Goal {
  id: string;
  organizationId: string;
  projectId: string | null;
  ownerId: string; // the human who owns this outcome
  title: string;
  desiredOutcome: string;
  constraints: string[];
  deadline: Date | null;
  budget: { maxCostUsd: number | null };
  verificationCriteria: VerificationCriterion[]; // embedded — same pattern as Requirement.acceptanceCriteria
  status: "DRAFT" | "PLANNING" | "PLANNED" | "APPROVED" | "IN_PROGRESS" | "VERIFYING" | "COMPLETED" | "FAILED" | "CANCELLED";
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface VerificationCriterion {
  id: string;
  text: string;
  satisfied: boolean;
}

interface TaskPlan {
  id: string;
  organizationId: string;
  goalId: string;
  version: number; // re-planning creates version N+1, never mutates an approved plan in place
  status: "PROPOSED" | "APPROVED" | "REJECTED" | "SUPERSEDED";
  assumptions: string[];
  risks: string[];
  estimatedCostUsd: number | null;
  tasks: PlannedTask[]; // embedded
  plannerModelProvider: string;
  plannerPromptVersion: string;
  humanEdits: string | null; // free-text summary of what a human changed before approving — never silently discarded
  createdByUserId: string; // who requested the plan (the goal owner, usually)
  decidedByUserId: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PlannedTask {
  id: string;
  title: string;
  description: string;
  order: number;
  dependsOnTaskIds: string[]; // TaskDependency, embedded as edges within the same plan
  requiredSkillNames: string[];
  assignedAgentDefinitionId: string | null; // set by matching, §"Matching"
  assignedUserId: string | null; // a human, when no eligible employee exists or a human explicitly reassigns
  workItemId: string | null; // set once the plan is approved and a real WorkItem is created
  status: "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "DONE" | "FAILED" | "BLOCKED";
}
```

`Escalation` is the one entity from the list that stays a real, independent
collection — an admin needs "every open escalation across every goal," the
same cross-cutting query shape `Approval`/`AuditLogEntry` already answer,
which embedding inside one `Goal` document could not.

``` ts
interface Escalation {
  id: string;
  organizationId: string;
  goalId: string;
  plannedTaskId: string | null;
  reason: string;
  status: "OPEN" | "RESOLVED";
  createdAt: Date;
  resolvedAt: Date | null;
  resolvedByUserId: string | null;
}
```

## Planning

`proposeGoalPlan` lives in `@pulseos/ai` (not `@pulseos/application`,
which cannot depend on it) — the same shape as every other propose-flow
orchestrator: OBSERVE/UNDERSTAND the goal, gather evidence (existing
`WorkItem`s and `Requirement`s matched deterministically, no vector DB,
same §27 reasoning), build a deterministic honest-floor draft (one task
restating the goal, no invented dependencies), refine it through
`generateStructured` against a versioned schema/prompt, run duplicate
checks against internal work (§27) before anything is proposed, and
persist an `AgentRun` recording the planner's own input, model/prompt
version, and output — planning is itself an audited agentic operation
(§18), not a bypass of it.

## Matching

Deterministic and explainable, not ML: a `PlannedTask` is matched to the
first `ACTIVE` `AgentDefinition` in the organization whose `skillIds`
cover every skill the task's `requiredSkillNames` resolve to. No match
leaves `assignedAgentDefinitionId` null — an unassigned task is not an
error, it is a task a human will pick up, exactly like today's unassigned
`WorkItem`s already work.

## Approval

Two distinct gates, not one:

1.  **The plan itself.** `decideTaskPlan` — a human reviews the whole
    proposed plan (tasks, dependencies, assignments, risks, cost) and
    approves, rejects, or edits it. Approving a plan is what authorizes
    creating one real internal `WorkItem` per `PlannedTask` — the human
    already reviewed each task by name, so this *is* the human approval
    §22 requires for creating internal work, the same trust boundary
    already established for `work.createFromDocument`/`work.createFromMeeting`.
2.  **Every consequential external action** a task eventually causes
    (a Jira write, a GitHub PR, an email) still goes through the existing
    `Approval`/`classifyAction` machinery unchanged, whenever Milestone 15
    or 16 actually executes it. Plan approval never pre-authorizes an
    external write; it only authorizes the task existing as real internal
    work.

## Re-planning

`proposeGoalPlan` called again for a `Goal` that already has a plan
supersedes the previous one (`SUPERSEDED`, never mutated) and creates
version N+1. Milestone 14 does not automatically detect "a task failed" or
"an employee was paused" and trigger this itself — that requires event-
driven infrastructure Milestone 15 provides. For now, re-planning is a
manually-triggered service call; wiring automatic triggers is explicitly
Milestone 15's job, not invented early here.

## Verification and closing a goal

A `Goal` never reaches `COMPLETED` because every `PlannedTask` reports
`DONE` — only because every `VerificationCriterion.satisfied` is `true`.
Marking a criterion satisfied is a distinct, explicit action (a human or
QA decision, mirroring how `AcceptanceCriterion` already works), never
inferred from task status alone.

## Permissions

Two new entries, same pattern as `agent.read`/`agent.manage`:

``` text
goal.read    — view goals, plans, and escalations
goal.manage  — create goals, request plans, decide plans, mark criteria satisfied, resolve escalations
```

Granted to `OWNER`/`MANAGER`/`PRODUCT_OWNER` (`goal.manage`) and every
internal role (`goal.read`) — same boundary as §74's `agent.read`/
`agent.manage`, `CLIENT` excluded for the same reason.

------------------------------------------------------------------------

# 76. Durable Agent Runtime

Milestone 15. This is the first AI-workforce milestone with a real
out-of-process infrastructure dependency (a task queue) that this
environment cannot verify live — no GCP credentials, no deployed Cloud
Run service, the same gap every real external adapter since Milestone 6
already carries (`AnthropicProvider`, `JiraCloudService`,
`GitHubAppService`, `GcsObjectStorage`). It gets the same treatment: a
real, unverified-live cloud adapter (`CloudTasksQueueProvider`) plus a
genuinely-working local one (`InProcessQueueProvider`) that actually
leases, retries, checkpoints, and dead-letters — not a mock pretending to,
the same distinction §0 already draws for every other adapter pair here.

## Data shape — two real collections, one folded in

`ToolInvocation` is not its own collection: whatever an executor actually
does (an AI call, a Jira write) already produces its own `AgentRun` with
full step/action detail (§18, §25) — an `AgentJob` only needs to record
*which* `AgentRun` its work produced (`agentRunId`), not duplicate the
steps a second time. `DeadLetterRecord` is not its own collection either —
a dead-lettered job is still a job, just terminal (`status:
'DEAD_LETTERED'`), so listing dead letters is `listByOrganization(ctx, {
status: 'DEAD_LETTERED' })` against the same `AgentJob` collection, the
same reasoning §75 already used to fold `TaskDependency`/`AgentAssignment`
into `TaskPlan`.

``` ts
type AgentJobStatus =
  | "QUEUED" | "LEASED" | "RUNNING" | "WAITING_APPROVAL"
  | "SUCCEEDED" | "FAILED" | "CANCELLED" | "DEAD_LETTERED";

interface Checkpoint {
  id: string;
  label: string; // e.g. "work-item-in-progress", "approval-requested"
  data: Record<string, unknown>; // opaque — whatever the executor needs to resume
  at: Date;
}

interface RunAttempt {
  id: string;
  attemptNumber: number;
  startedAt: Date;
  endedAt: Date | null;
  outcome: "SUCCEEDED" | "FAILED" | "TIMED_OUT" | null;
  errorMessage: string | null;
}

interface AgentJob {
  id: string;
  organizationId: string;
  jobType: string; // a registered executor name, e.g. "plannedTask.execute"
  payload: Record<string, unknown>; // opaque to the runtime, meaningful to the executor
  /** Deduplicates a real-world action across a retried/duplicated enqueue — the same write-once idempotency guard `Approval.executedAt` already provides, generalized. */
  idempotencyKey: string;
  status: AgentJobStatus;
  attempts: RunAttempt[]; // embedded
  checkpoints: Checkpoint[]; // embedded, most recent last
  maxAttempts: number;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  scheduledAt: Date; // when eligible to run — supports delayed/scheduled triggers
  correlationId: string; // ties back to the goal/assignment/AgentRun/audit chain (§18's own field, threaded through)
  approvalId: string | null; // set while WAITING_APPROVAL
  agentRunId: string | null; // set once the executor's own AgentRun exists
  result: unknown | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

## Queue abstraction

``` ts
interface QueueProvider {
  enqueue(job: AgentJob): Promise<void>;
}
```

`CloudTasksQueueProvider` creates a Cloud Task pointing at a webhook route
(`POST /api/workers/agent-jobs`), matching §55's "Cloud Run scale-to-zero"
cost-control preference over an always-on worker fleet — real code,
unverified live, same caveat as every other real adapter.
`InProcessQueueProvider` is what actually runs here: enqueue just persists
the job (already `QUEUED`); the runtime below does the rest by directly
querying the repository, since there is no deployed push/pull transport to
abstract locally.

## Runtime: leasing, retries, checkpoints, dead-lettering

`AgentJobRuntime` (`workers/event-processing`) holds no state of its own —
every fact it needs (which jobs are eligible, who holds a lease, how many
attempts have run) lives in the `AgentJob` document. This is deliberate,
not an oversight: it is what makes "survives a worker restart" true by
construction rather than by luck — a fresh `AgentJobRuntime` instance
pointed at the same repository picks up exactly where an old one left off,
including reclaiming a job whose lease expired because its owner crashed
mid-run.

`runWorkerOnce(ctx)`:

1.  Finds one eligible job — `QUEUED`, or `LEASED`/`RUNNING` with an
    expired `leaseExpiresAt` (an orphaned lease from a crashed worker).
2.  Leases it (`leaseOwner`, `leaseExpiresAt` in the near future) and
    marks it `RUNNING`.
3.  Looks up the job's registered executor by `jobType` and calls it with
    the job and its checkpoints so far.
4.  The executor returns one of `SUCCEEDED` (with a result),
    `WAITING_APPROVAL` (with an `approvalId` — the runtime stops touching
    this job until something explicit calls `resumeAgentJob`),  or `FAILED`
    (with `retryable`).
5.  A retryable failure under `maxAttempts` is rescheduled with
    exponential backoff (`scheduledAt` pushed forward); at `maxAttempts`,
    or a non-retryable failure, the job becomes `DEAD_LETTERED`.

`resumeAgentJob(jobId)` — called once, by the same `decideApproval`/
`decideTaskPlan` path that already resolves every other `Approval` in this
system — moves a `WAITING_APPROVAL` job back to `QUEUED` so the next
`runWorkerOnce` picks it up. Because the transition out of
`WAITING_APPROVAL` is itself a single tenant-scoped repository write, a
duplicate resume call is a no-op, not a double-resume — the same
`Approval.executedAt` write-once shape, generalized.

## Executor: `plannedTask.execute`

The one registered executor Milestone 15 ships, demonstrating the runtime
against Milestone 14's own leftover: an approved `PlannedTask` that has
never actually run. It moves the task's linked `WorkItem` from `BACKLOG`
through `TODO` to `IN_PROGRESS` (checkpoint — both real transitions on the
existing §11 table, not a shortcut around it), and — if the task's
assigned skill requires approval — requests a real `Approval` and returns
`WAITING_APPROVAL`; once approved, resumes and moves the `WorkItem` to
`IN_REVIEW`, writes a real `AuditLogEntry`, and returns `SUCCEEDED`.
`IN_REVIEW`, not `DONE`: `IN_PROGRESS` has no legal direct transition to
`DONE` on the existing table anyway (the real path runs through review/QA),
and an AI-completed task claiming `DONE` on its own would skip exactly the
human oversight §22 and Milestone 11's QA workspace both exist for. No new
external system is invented for this milestone to demonstrate against — it
reuses the real `WorkItem`/`Approval`/audit machinery every other write
path here already does, which is exactly the "one verified/audited
external result" the exit criteria asks for.

## Budgets

Before leasing a job whose payload names an `agentDefinitionId`, the
runtime counts that definition's `AgentJob`s created in the last 24 hours
against its `budget.maxRequestsPerDay` (§74) and refuses to lease over
budget — real and enforced, deliberately limited to a request-count check
rather than a cost-based one: cost tracking depends on token usage, which
§54/Milestone 12 already documents as an honest, unresolved gap for the
`generateStructured` path most executors would use.

## Explicitly not done

- Migrating Milestones 8/9/11's existing synchronous document/meeting/QA
  processing onto this runtime — real, valuable, and explicitly out of
  this milestone's own scope note ("move long document, meeting, AI, and
  delegated-task processing out of request handlers" describes the
  runtime's purpose, not a mandate to rewire three already-shipped,
  working milestones in the same pass that builds the runtime itself).
- A dedicated job-monitoring UI — §"Scope" asks only to "surface job
  state... in the existing audit/run views," not a new page; Milestone 19
  owns the full workforce UI.

# 77. Coding Agent Execution and Pull Request Delivery

Milestone 16. "PulseOS supervises an existing coding runtime rather than
building a coding model" (the milestone's own framing) — the model's job
is a small, grounded, schema-validated implementation *plan*
(`CodeChangePlan`); a deterministic executor is what actually touches a
filesystem, runs commands, and pushes to git. This split is not
incidental: it's what lets the executor, which runs under the durable
runtime's zero-permission `systemContextForJob` (§76), never need to call
an `authorize()`-gated function at all — the plan is generated once,
under the real, authorized caller's `TenantContext`, before the job is
ever enqueued.

No external coding-runtime vendor is named anywhere in the architecture
or `.env.example` — the same situation Milestone 9 already documented for
speech-to-text (`MockTranscriptionProvider`'s own doc comment). Building
a "real" adapter against an unrequested SaaS coding agent would be
inventing an integration, not filling a scaffolded one. The one real,
functioning implementation, `LocalGitCodingRuntimeProvider`, is real code
that genuinely clones, branches, commits, and pushes with actual `git`
subprocesses — the "unverified live" half is only that this environment
has no real GitHub App credentials to clone/push a real `github.com`
repository with; a plain local path is used as the remote instead (real
git, real push, real branch — just not GitHub's servers), auto-bootstrapped
on first use the same way `LocalDiskObjectStorage` stands in for GCS.

## Isolation — what's real here, and what genuinely isn't

- **Filesystem**: a fresh, uniquely-named OS temp directory per run,
  removed on teardown. Real.
- **Process**: every command is spawned directly (no shell, except the
  one documented Windows exception below), so shell metacharacters in a
  commit message or file path can't be interpreted as separate commands.
  Real.
- **Commands**: a fixed allowlist — `git` (any subcommand, since the
  executor's own call sites are the only caller) and `npm` restricted to
  `ci`/`install`/`run`/`test`. No `node` entry, deliberately: `node -e
  <script>` would be an unrestricted escape hatch around every other
  restriction here, and nothing in this milestone's executor needs raw
  `node`. Enforced by `runCommand` itself, not left to the caller. Real.
- **Environment**: the child process receives an explicit allowlist of
  names it needs to function (`PATH`, a handful of Windows path/shell
  variables, a synthetic non-secret git commit identity) — every API key,
  webhook secret, and credential in this process's own environment is
  simply absent, not merely unused. Real.
- **Time**: a wall-clock timeout kills the process tree. Real.
- **Secrets in output**: a redaction pass (known credential values, plus
  generic GitHub-token/AWS-key/PEM-block patterns) runs on every captured
  command output before it's stored. Real, defense-in-depth on top of the
  environment stripping above.
- **Filesystem/CPU/network namespacing**: not real. There is no
  container or VM runtime available in this environment (no Docker, same
  class of gap as "no Java runtime," "no GCP credentials") — a properly
  sandboxed coding agent in production would run each workspace inside a
  container or microVM (gVisor, Firecracker, plain Docker), which this
  implementation does not do. The command allowlist substantially narrows
  what a compromised or malicious proposal could do even without that
  layer (no `curl`/`wget`/arbitrary binary is reachable at all), but this
  is a documented limitation, not a silent one.

## Credentials

A GitHub App installation token, minted per-run and scoped down with
GitHub's own `repositories`/`permissions` request fields to exactly the
one target repository and the two permissions a coding run needs
(`contents: write`, `pull_requests: write`) — "short-lived,
least-privilege repository credentials for the specific assignment," the
milestone's own words. Embedded directly in the authenticated clone URL
(`https://x-access-token:<token>@github.com/owner/repo.git`), added to
the secret-redaction list for that run, and explicitly revoked
(`DELETE /installation/token`, best-effort — teardown proceeds either
way) once the workspace is torn down. Unverified live, same caveat as
`GitHubAppService` since Milestone 7: no GitHub App is configured here, so
`LocalGitCodingRuntimeProvider`'s local-remote path is what actually runs,
minting nothing.

## Repository access — internal entities are the source of truth

A coding run's target is always an org-connected `GitHubRepository.id`,
resolved with a tenant-scoped lookup — never a free-text repository name
a caller could point anywhere. `startCodingAssignment` (`@pulseos/ai`)
refuses immediately if the id doesn't resolve within the caller's
organization, and the executor re-checks the same thing before ever
provisioning a workspace (defense in depth against a tampered job
payload). This is what makes "the runtime cannot access an unauthorized
repository" (the milestone's exit condition) a lookup, not a policy a
caller could talk their way around.

## Data shape — one real collection

`CodingRun` — session metadata, steps (commands/file-changes/test-runs/
security-scans, embedded, same folding reasoning as `AgentJob.checkpoints`
and `AgentRun.steps`), changed-file stats, and the resulting PR's
identifiers, once one exists. No separate `ToolInvocation`/`ArtifactSet`
collection: a step's full (untruncated, redacted) output lives in
`ObjectStorage` when it's large, referenced by `artifactRef`; the domain
record only ever holds a bounded preview.

## Flow — one pass, then a lightweight resume

`startCodingAssignment` (real user context): validates the assignment
(active employee, connected repository, no already-active run on this
work item), drafts a grounded `CodeChangePlan` (honest-floor-then-
`generateStructured`, same shape as every orchestrator here), creates the
`CodingRun`, and enqueues a `codingAssignment.execute` `AgentJob` (§76)
with the plan already attached to its payload.

The executor's **first pass** — provision, apply the plan's file changes,
scan them for secret-shaped content *before* they ever touch disk, run
`npm test` if the cloned repo has one, diff, commit, push, tear down the
workspace and revoke the credential — all happens in one call, never
resumed mid-workspace: a crashed attempt's temp directory is not
something a different worker (possibly a different machine, in a real
deployment) can pick back up, unlike the durable state `AgentJob` itself
carries. Once the branch is pushed, it's durable on the remote regardless
of the workspace's own lifetime, so nothing about the resumed half needs
a workspace at all.

Pushing the branch itself is not approval-gated — it's an isolated,
reversible action nobody sees until a PR exists. **Opening the pull
request is** ("require human review for pull requests," the milestone's
own words): the first pass ends by requesting a real `Approval`
(`code.proposePullRequest`, `REQUIRES_APPROVAL`) and returning
`WAITING_APPROVAL`, exactly like `agentJob.completeTask` (§76). The
**resume pass** — triggered by the same generic `Approval` decision path
every other action type here uses (`write-orchestrator.ts`'s
`executeApproval` dispatch, one more case) — does one thing: call
`GitHubService.createPullRequest`, record the resulting
`PullRequestSnapshot`, link the `WorkItem` (`GITHUB_PULL_REQUEST`, the
same external-link type Milestone 7's webhook correlation already uses),
and mark the `CodingRun` `PR_PROPOSED`.

There is deliberately no `mergePullRequest` capability anywhere in this
stack — `production.mergePullRequest` has been `FORBIDDEN` in the Action
Policy Engine since Milestone 5 (§22), and `GitHubService` never grew a
method policy would refuse to let anything call.

## Explicitly not done

- Real repository content is never given to the model. The workspace a
  plan targets doesn't exist yet when `startCodingAssignment` runs
  (proposal happens before provisioning) — a real "reads the codebase
  before proposing" capability is a deeper capability than this
  milestone's vertical slice claims. The deterministic honest-floor draft
  reflects this: a small, safe, always-valid change (a tracking note
  under `docs/developer-agent/`), refined but not fundamentally
  reimagined by `generateStructured`.
- Container/VM-level sandboxing (see "Isolation" above) — no such runtime
  is available in this environment.
- Handling review feedback as a new versioned assignment/run — the
  milestone's own scope note describes this; nothing here yet re-runs a
  coding assignment in response to PR review comments. A real, scoped
  follow-up once Milestone 17's provenance graph exists to link the
  versions together.
- A dedicated coding-run UI — same "ahead of Milestone 19" reasoning §76
  already applies to job state; `GET /api/org/[slug]/coding-runs/[id]`
  and `GET .../work-items/[id]/coding-assignments` exist and are fully
  functional, just not surfaced in a page yet.

# 78. Unified Work Graph

Milestone 17. The milestone's own "Explicitly out of scope" list rules
out two tempting overreaches: replacing every existing aggregate with
generic graph nodes, and introducing a graph database without a
demonstrated need. Read together with "Add first-class entities where
absent," the honest reading is narrower than the literal entity list:
most of the nodes this graph traverses already exist as real, tested
domain entities (`WorkItem`, `Requirement`, `Commitment`, `Goal`,
`JiraIssueSnapshot`, `PullRequestSnapshot`, `CodingRun`, `Release`,
`AgentDefinition`) — this milestone adds the *edges* connecting them, plus
the two genuinely new node types nothing existing already covers.

## Reused as graph nodes, not duplicated

- **"BusinessGoal"** → `Goal` (§75, Milestone 14) already is this: an
  owner-set desired outcome with verification criteria. A second,
  parallel `BusinessGoal` entity would just be `Goal` with a different
  name.
- **"Decision"** → `Commitment` (§32, Milestone 9) already is this: who
  committed to what, sourced from a specific meeting timestamp. The graph
  treats every `Commitment` as a decision node directly.

## Genuinely new entities

`TestRun` — a real QA verdict (`PASSED`/`FAILED`), recorded the moment a
`WorkItem` actually leaves `TESTING` for `DONE` or `FAILED` (§11's own
transition table) — previously that moment produced a status change and
nothing else; now it also produces a small, queryable piece of evidence.

`Outcome` — did the delivered work achieve its intended business result
(`POSITIVE`/`NEGATIVE`/`NEUTRAL`/`UNKNOWN`)? Attached to a `WorkItem`
(required) and optionally a `Release` — `Release` (§2) was scaffolded in
Milestone 2 but never grew a real assignment mechanism (no
`WorkItem.releaseId`, no release-management workflow), and building one
is a different feature than a provenance graph. `Outcome.releaseId`
stays nullable so the graph's own exit-condition traversal
("...→ release/outcome") doesn't require solving release management
first.

## `WorkRelation` — the graph itself

```ts
type NodeType =
  | "GOAL" | "COMMITMENT" | "REQUIREMENT" | "WORK_ITEM" | "MEETING" | "DOCUMENT"
  | "JIRA_ISSUE" | "CODING_RUN" | "PULL_REQUEST" | "TEST_RUN"
  | "RELEASE" | "OUTCOME" | "AGENT_DEFINITION" | "USER" | "KNOWLEDGE_ITEM";
// MEETING/DOCUMENT were always part of this milestone's own edge list below
// (`MEETING|DOCUMENT --CREATED--> WORK_ITEM`); KNOWLEDGE_ITEM was added at
// Milestone 18 (§79) for the MENTIONS edge.

type RelationType =
  | "DECIDED" | "REQUIRES" | "CREATED" | "BLOCKS" | "ASSIGNED_TO"
  | "IMPLEMENTED_BY" | "VERIFIED_BY" | "DEPLOYED_AS" | "CAUSED" | "DELIVERED_BY"
  | "MENTIONS"; // KNOWLEDGE_ITEM --MENTIONS--> WORK_ITEM, added at Milestone 18 (§79)

type Provenance = "HUMAN_CONFIRMED" | "SYSTEM_DERIVED" | "AI_INFERRED";

interface WorkRelation {
  id: string;
  organizationId: string;
  projectId: string | null;
  sourceType: NodeType; sourceId: string;
  relationType: RelationType;
  targetType: NodeType; targetId: string;
  provenance: Provenance;
  confidence: number; // 0..1 — 1.0 for a structural fact (an existing foreign key/link), lower for anything inferred
  validFrom: Date;
  validTo: Date | null; // null = currently valid; set, never deleted, on invalidation — the edge's history stays queryable
  createdByUserId: string | null;
  createdByAgentRunId: string | null;
  createdAt: Date; updatedAt: Date;
}
```

Fixed edge directions and meanings, chosen once and documented rather
than left ambiguous: `COMMITMENT --DECIDED--> WORK_ITEM` (a decision led
to this task, via `Commitment.linkedWorkItemIds`); `REQUIREMENT
--REQUIRES--> WORK_ITEM` (this requirement is fulfilled by this work);
`MEETING|DOCUMENT --CREATED--> WORK_ITEM` (matches `WorkItem.source` and
its `externalLinks`); `WORK_ITEM --ASSIGNED_TO--> USER|AGENT_DEFINITION`;
`WORK_ITEM --IMPLEMENTED_BY--> JIRA_ISSUE|PULL_REQUEST|CODING_RUN`;
`WORK_ITEM --VERIFIED_BY--> TEST_RUN`; `WORK_ITEM --DELIVERED_BY-->
OUTCOME`. `BLOCKS`, `DEPLOYED_AS`, and `CAUSED` are declared in the
vocabulary (so a future milestone with real blocking/deployment/incident
data doesn't need a schema change) but have no backfill source today —
see "Explicitly not done."

**Deduplication**: `recordWorkRelation` looks up an existing *valid*
(`validTo: null`) edge with the same `{sourceType, sourceId,
relationType, targetType, targetId}` before creating — a repeated
backfill or a repeated incremental write is a no-op, not a growing pile
of identical edges. **Invalidation** sets `validTo`, never deletes — an
edge derived from a projection that later changed (a PR that got closed
without merging, say) becomes historically visible but no longer
"current," the same reasoning `TaskPlan.supersede` (§75) and
`AgentJob.checkpoints` (§76) already apply: append, don't destroy.

## Backfill and incremental creation

`backfillWorkRelationsForOrganization` derives every edge above from
already-persisted state — since every node type it reads already exists
and is already tenant-isolated, this is a read-heavy reconciliation pass,
not a new data-collection effort. Confidence is always `1.0` here: every
edge comes from an existing foreign key or link field, not a guess.
Idempotent by the dedup rule above — safe to re-run.

Incremental creation is wired at the one *new* write this milestone adds
(`TestRun`/`Outcome`, created via `recordTestRunForContext`/
`recordOutcomeForContext`, each immediately followed by its
`WorkRelation`) — proving the incremental path is real, not just backfill.
The existing write paths that already produce backfillable relationships
(goal→work-item assignment, Jira/GitHub correlation, meeting commitments)
are **not** additionally instrumented to write relations eagerly at
write time in this pass — `WorkServiceDeps` is depended on by 13 other
files across three packages and two workers, and adding a required new
dependency to it would force every one of them to change for a milestone
whose own exit condition backfill alone already satisfies. A real,
scoped follow-up, not a silent gap: re-running backfill after any of
those writes produces the same relations incremental writes would have.

## Traversal and authorization

`traverseWorkGraph(ctx, { nodeType, nodeId, direction, maxDepth })` walks
outgoing/incoming/both-direction edges from a starting node, returning
each reachable node's type/id alongside the edge that reached it
(relation type, provenance, confidence) — the same shape answers "why"
(walk `DECIDED`/`REQUIRES` backward), "what changed" (filter by
`updatedAt`), "who owns this" (`ASSIGNED_TO`), "what is blocked"
(`BLOCKS`, once real data exists), and "what evidence proves completion"
(`VERIFIED_BY`/`DELIVERED_BY`) without four separate query functions.

Authorization during traversal is structural, not a new per-node ACL
layer: every repository call inside the traversal is scoped by the
caller's own `TenantContext`, the same mechanism every repository in this
codebase already enforces (§7) — a relation or node belonging to another
organization is never fetched in the first place, so "leaking" it isn't
a case that needs separate handling. PulseOS's authorization model is
per-organization, not per-record; building record-level ACLs the rest of
the system doesn't have would be a new capability, not a graph feature.

## Explicitly not done

- `Message` (communication/chat) — no communication connector exists yet
  (Slack/Teams/Loom/Outlook/Gmail are Milestone 18's own scope); there is
  no real data to back a `Message` node today. Same reasoning as every
  other "don't invent an integration nothing requests" decision in this
  codebase (`MockTranscriptionProvider`, the coding-runtime vendor
  decision, §77).
- `Build`/`Deployment`/`Incident` as persisted entities — no CI, deployment,
  or incident-management data source exists anywhere in this codebase
  (the GitHub webhook only processes `pull_request`/`push`, never
  `workflow_run`/`deployment`/`check_run`; no incident tool was ever
  named). The relation vocabulary reserves `DEPLOYED_AS`/`CAUSED` for
  when a real source exists; inventing entities with nothing real to
  populate them would violate "internal entities are the source of truth."
- Eager incremental relation-writing at every existing write path (see
  above) — backfill covers the same ground, safely re-runnable.
- A graph-backed UI page — the traversal service and its API route exist
  and are fully functional; Milestone 19 is where a dedicated visual
  surface belongs, same "ahead of schedule" reasoning §76/§77 already
  apply to their own state.
- AI Search's context retrieval gains one new, bounded capability
  (a target `WorkItem`'s immediate graph neighborhood, with provenance/
  confidence, appended to context) rather than a full graph-native
  retrieval rewrite — proportionate to what a single work item's grounded
  answer needs, not a general-purpose graph query language exposed to the
  model.

# 79. Knowledge and Communication Connectors

Milestone 18. The scope list names six connectors "in this order"
(Confluence, Slack, Teams, Loom, Outlook, Gmail); the exit condition asks
for something narrower and concrete: "a seeded project connects **at
least one** knowledge connector and **one** communication connector."
Jira (§26) and GitHub (§28) each took a full milestone to build for real;
six connectors, each with OAuth, refresh, sync, webhooks, reconciliation,
cursor state, rate-limiting, health, retry, and disconnect, is not a
vertical slice. This milestone builds the **first** of each — Confluence
(knowledge) and Slack (communication) — behind a shared, generalized
contract, so Teams/Loom/Outlook/Gmail are a repeat of an established
pattern for a later milestone, not a redesign. `IntegrationProvider`
(§10) already declares all six (no `IntegrationAccount` for the other
four can exist yet — nothing routes to them, same "reserve the
vocabulary slot" reasoning §78 uses for `BLOCKS`/`DEPLOYED_AS`/`CAUSED`).

## One normalized entity, not one per source

`KnowledgeItem` — a Confluence page and a Slack message are both "a piece
of external content PulseOS ingested and can point work at," so they
share one collection with a `type` discriminant
(`CONFLUENCE_PAGE`/`SLACK_MESSAGE`, extensible), rather than a
`ConfluencePage` entity and a `Message` entity duplicating the same
shape. `ConnectorSyncState` tracks cursor/health per scope
(`NEVER_SYNCED → HEALTHY ⇄ ERROR`) — one entity, reused by both
connectors, not a bespoke health tracker per source.

```ts
type KnowledgeItemType = "CONFLUENCE_PAGE" | "SLACK_MESSAGE";

interface KnowledgeItem {
  id: string; organizationId: string; projectId: string;
  integrationAccountId: string;
  type: KnowledgeItemType;
  externalId: string; // dedup key alongside (organizationId, type)
  title: string; // page title, or "#channel @ timestamp" for a message
  url: string | null;
  excerpt: string; // bounded preview, not the full raw page/thread
  authorExternalName: string | null;
  sourceUpdatedAt: Date;
  syncedAt: Date;
}
```

## Scope selection, not tenant ingestion

Connecting binds one Confluence space or Slack channel to one PulseOS
project (`KnowledgeItem.projectId`) — "do not ingest an entire tenant by
default" is enforced structurally: `syncKnowledgeScope` takes an explicit
`scopeKey` (space key / channel id) and there is no "sync everything"
call anywhere in this milestone.

## Correlation — deterministic first, and only that, this pass

A `KnowledgeItem`'s title/excerpt is scanned for a Jira issue key
(`[A-Z][A-Z0-9]+-\d+`, the same deterministic pattern
`extractJiraKeys`/§29 already established for PR correlation) matching an
existing `WorkItem`'s `JIRA_ISSUE` external link. A match creates a
`WorkRelation` (`KNOWLEDGE_ITEM --MENTIONS--> WORK_ITEM`, §78's
vocabulary gains one entry) with `provenance: 'SYSTEM_DERIVED'` and
`confidence: 1.0` — a real regex match against a real linked issue key,
not a guess. "AI suggestions second" (the milestone's own ordering) is
not implemented this pass: fuzzy/semantic correlation without a Jira-key
anchor would be `AI_INFERRED` and needs a real `AIModelProvider` call
this milestone doesn't add — a scoped, honest follow-up.

## Source ACLs — a real, honest limitation, not a fake preservation

"Preserve source ACLs and re-check access at query time" would need
either a per-external-user identity mapping (no PulseOS user is linked to
a Confluence/Slack account anywhere in this codebase) or a per-project
read gate (no entity in this codebase — `WorkItem` included — is gated
by `ProjectMember`; every read is authorized at the organization level,
`work.read`-shaped, §9). Building bespoke per-project ACLs for
`KnowledgeItem` alone, when nothing else here has them, would be a new
authorization capability, not a connector feature. `KnowledgeItem` reads
are gated the same way everything else is — `knowledge.read`, an
organization-level permission — and this file says so plainly rather
than claiming a narrower guarantee this codebase cannot yet back up.

## Webhooks, tokens, and what's real

`verifySlackWebhookSignature` (Slack's `v0:timestamp:body` HMAC-SHA256
scheme) is real, pure-crypto, fully tested — no external system needed,
the same category as `verifyGitHubWebhookSignature` (§29). Connecting
reuses `beginOAuthState`/`consumeOAuthState` (§52, Milestone 12) rather
than a second CSRF-protection implementation. Both `ConfluenceCloudService`
and `SlackApiService` are real, unverified-live REST adapters — no
Confluence/Slack app is configured in this environment, so
`MockConfluenceService`/`MockSlackService` are what actually run, same
`.env.example` "leave blank to run the labelled mock adapter" pattern as
every integration since Milestone 6.

## Explicitly not done

- Teams, Loom, Outlook/Calendar, Gmail/Calendar — the vocabulary slot
  exists; no adapter does. A repeat of this milestone's own pattern, not
  a redesign, when a future milestone builds them.
- Sending anything. Communication connectors are read-only, as the
  milestone requires; no draft-and-approve reply flow exists to gate,
  because nothing here writes to Slack/Confluence/Outlook/Gmail at all.
- Recurring/scheduled sync — `syncKnowledgeScope` is callable on demand
  (an API route); wiring it onto §76's durable job runtime as a
  `connector.sync` job type with real polling would need a scheduler
  (Cloud Scheduler) this environment has no more access to than Cloud
  Tasks itself (§76's own gap).
- Per-user source-ACL enforcement (see above) — an honest, documented
  gap, not a silent one.
- AI-assisted (fuzzy/semantic) correlation — deterministic Jira-key
  matching only, this pass.

# 80. AI Workforce Workspace

Milestone 19. Five milestones in a row (15-18) deliberately built the
backend for AI-workforce execution before its UI — "ahead of Milestone
19" is the literal phrase §76-§79 each use for their own deferred
surfaces. This is that milestone: mostly wiring already-real state onto
screens, not new domain concepts. The exit condition is the concrete
scope anchor, narrower than the milestone's own long feature list:
"configure and activate an AI QA Engineer, assign it through an approved
AI COO plan, monitor its durable run, inspect cost and evidence, handle
an escalation, and pause it. A developer sees the related task context
without access to admin-only workforce configuration." Every one of
those verbs already had a real API by the time this milestone started
(§74-§78) except three: *monitor a durable run* (no UI showed
`AgentJob`/`CodingRun` status anywhere), *handle an escalation* (shown,
never resolvable), and the explicit nine-label status vocabulary itself.

## What's new here, concretely

- `listAgentActivity` (`packages/application`) — an AI employee's current
  `AgentJob`s and `CodingRun`s, filtered to one `agentDefinitionId`. A
  standalone deps type, not an addition to `AgentServiceDeps` (depended
  on by every agent-lifecycle call site) — the same blast-radius
  reasoning §78 already applies to `WorkServiceDeps`.
  `GET /api/org/[slug]/agents/[agentId]/activity` exposes it; the
  Workforce page's employee profile renders it as "Current runs and
  history."
- The explicit status vocabulary (Proposed, Waiting Approval, Queued,
  Running, Blocked, Verifying, Completed, Failed, Cancelled) is a
  presentation-layer mapping (`apps/web/src/lib/workforce-status.ts`)
  over `AgentJob`/`CodingRun`/`TaskPlan`'s own real statuses — not a new
  persisted entity. `Blocked` and `Verifying` have no real backing state
  on `AgentJob`/`CodingRun` today (see "Explicitly not done") and are
  declared but unmapped, the same "reserve the vocabulary slot, don't
  invent the data" pattern §78/§79 already use for `BLOCKS`/`Message`.
- The Goals (AI COO) view gained dependency resolution (a task's
  `dependsOnTaskIds` shown as real titles, not raw ids), the plan's
  `estimatedCostUsd` (already returned by the API, simply never
  rendered), a link from an assigned task to its AI employee's profile,
  and a working "Resolve" action on open escalations
  (`resolveEscalationForContext` already existed since Milestone 14; the
  UI just never called it).
- The QA workspace gained a live "AI employee activity" panel — a
  `CodingRun`'s current status and, once one exists, its PR link — next
  to the requirement/evidence panel Milestone 11 already built. This is
  the "expected completion proof" and "current agent activity" the
  Developer/QA assignment-view scope item asks for, scoped to the one
  workspace where an AI QA Engineer's work is actually reviewed.
- The Universal Work Inbox (`/org/[slug]/inbox`,
  `apps/web/src/lib/inbox.ts`) unifies WorkItems actually needing action,
  pending Approvals, and open Escalations into one priority-ordered list.
  It does **not** separately re-fetch and re-deduplicate Jira tasks,
  GitHub reviews, QA failures, or meeting commitments — this system
  already funnels every one of those into a `WorkItem` (§29/§50
  correlation, §35 QA, §33 meetings, §79's `MENTIONS` edge for
  knowledge/comms). Re-doing that deduplication a second time in the
  Inbox would duplicate logic the rest of the architecture already owns;
  instead the Inbox reads the WorkItems that dedup already produced.
- The Hire workflow gained budget fields (`maxRequestsPerDay`,
  `maxCostUsdPerMonth`) — `AgentDefinition.budget` (§74) already existed
  and was already enforced by the durable runtime's daily-budget check
  (§76); the create form simply never exposed it.
- Role-based visibility for "admin-only workforce configuration" was
  already correct by construction, not new: the Workforce page's
  `canManage` flag is `agent.manage`, `agent.read` alone (every internal
  role, including `DEVELOPER`/`QA`) grants view-only access to the same
  page with every mutation control hidden — verified, not built, this
  pass.

## Explicitly not done

- The full "Hire AI Employee" wizard's remaining fields — objective,
  tools, knowledge scope UI, approval-rule authoring, triggers, and a
  "test task" execution step. `AgentDefinition.knowledgeScope`/
  `modelProvider` already exist and are settable via the API; the
  UI exposes name/instructions/permissions/budget/role-template today,
  not the full list. `knowledgeScope` and a real "assign a test task and
  watch it run" flow are real, scoped follow-ups, not silently dropped —
  the durable runtime and coding-run executor this would exercise are
  the same ones already tested end to end in §76/§77.
- `Blocked`/`Verifying` in the status vocabulary have no real backing
  state on `AgentJob`/`CodingRun` — declared, unmapped, same as
  `BLOCKS`/`Message`'s own "reserved slot" treatment elsewhere in this
  arc.
- No jsdom/React Testing Library harness — every test this milestone
  adds is either a pure-function unit test (the status-vocabulary
  mapping, the Inbox merge/priority logic — both directly testable
  under this repo's existing node-environment vitest config with zero
  new infrastructure) or an application-layer authorization test. Real
  component-render tests, an end-to-end browser flow, and accessibility
  tests are not implemented — the same "no Java runtime → no signed-in
  browser session" class of limitation this entire session has carried
  from Milestone 1 onward, now joined by "no component-test harness is
  configured," named explicitly rather than silently skipped.
- Cost display beyond the plan's `estimatedCostUsd` — real per-run token
  cost depends on the still-open `generateStructured` usage-tracking gap
  (§54/Milestone 12), unchanged by this milestone.

# 81. Evaluation, Observability, Budgets, and Production Governance

Milestone 20 — the last in the 13-20 arc. Its own scope list (full
structured logs/traces/metrics/dashboards/alerts across eleven event
categories, an 8-level budget hierarchy, six rate-limit categories,
multi-model routing, a full security-test suite, a CI regression gate)
describes an operations platform, not a vertical slice. The exit
condition is narrower and, unlike the scope list, entirely achievable
without infrastructure this environment doesn't have: "CI blocks a
deliberately regressed planner or unsafe tool-selection change; a
configured budget stops an over-budget run; dashboards trace one goal
from request through agents/tools/approval/verification; an operator can
diagnose and recover a failed job using documented runbooks; and the
production-readiness report shows measurable pass/fail evidence." This
milestone builds exactly those five things for real, and documents the
rest — a real observability *backend* (Grafana/OTEL collector/alerting)
chief among them — as gaps this environment cannot stand up, the same
class as "no GCP credentials," "no Java runtime," carried since
Milestone 1.

## Evaluations run in CI because CI already runs the test suite

§0.1's own CI pipeline (`.github/workflows/ci.yml`) already runs
`npm test` on every push and pull request — confirmed real and passing
against `main` since Milestone 12's own security review. "Run regression
evaluations in CI when prompts, schemas, models, tools, permissions, or
orchestrators change" doesn't need new CI wiring, then: it needs a real,
versioned evaluation *dataset*, expressed as real vitest tests under
`packages/ai/src/__tests__/evaluation/`, that CI already exercises on
every relevant change. Each scenario is a deterministic assertion against
already-real behavior (`classifyAction`, `MockAIModelProvider`'s
schema-validated honest floor, permission checks, duplicate detection) —
scored across the milestone's own six dimensions (factual grounding,
correct tool/agent choice, permission compliance, completeness, cost,
outcome verification) via a small scorer
(`packages/ai/src/evaluation/scorer.ts`) rather than five different ad
hoc assertion styles per file.

## Budgets — one new real, enforced level; the rest already exist

`AgentDefinition.budget.maxRequestsPerDay` (§74) has been enforced by
the durable runtime since §76. This milestone adds
`OrganizationBudget.maxRequestsPerMonth` — a real, hard-stop check at the
next level up, same reasoning as the per-agent one: a genuine
request-count enforcement, not a cost-based one, since cost-based
enforcement depends on the still-open `generateStructured` token-usage
gap (§54/Milestone 12, carried unresolved since it was first found).
`isWithinOrganizationBudget` runs in `runWorkerOnce` alongside the
existing per-agent check — a job over either budget stays `QUEUED`,
tried again once the month/day rolls over, never silently dropped.

## Rate limits — new categories on the existing mechanism

§52/Milestone 12 already built a real `RateLimiter` (`FirestoreRateLimiter`
transactional, `InMemoryRateLimiter` local) and `enforceRateLimit`. This
milestone adds `AUTH` (sign-in attempts — brute-force resistance) and
`WEBHOOK` (Slack/GitHub push volume, independent of the AI/write budgets
those categories share today) as real, applied categories, rather than
re-deriving the rate-limiter mechanism itself.

## Model fallback, honestly scoped

Only one real model vendor is named anywhere in this codebase
(`AnthropicProvider`) — there is no second real vendor to route between,
the same "don't invent an unrequested integration" reasoning applied to
transcription (§9) and the coding-runtime vendor decision (§77).
`FallbackAIModelProvider` wraps a real provider and falls back to the
mock on failure — a real, working degradation path with a logged reason,
not a weakened one: the mock's own schema validation applies identically,
so a fallback answer is exactly as grounded as a mock-only run already
is throughout this codebase's test suite.

## Goal trace — real correlation, no new dashboard backend

Not every entity carries its own `correlationId` back to a goal —
`AgentRun` and `CodingRun` do not. Only `AgentJob` and `AuditLogEntry`
carry a real `correlationId` (§18); `Approval` links back via its own
`agentRunId` instead. `traceGoal` resolves the chain correctly rather
than assuming a field that isn't there: filter `AgentJob`s where
`correlationId === goalId`, collect those jobs' `agentRunId`s, then use
that id set to pull the matching `AgentRun`s, `Approval`s (via
`agentRunId`), and `AuditLogEntry`s (via `correlationId`) — plus
`CodingRun`s and `Escalation`s resolved through the goal's own
`TaskPlan`/`WorkItem` ids. This milestone adds one read path,
`GET /api/org/[slug]/goals/[goalId]/trace`, that walks this chain for
one goal and returns a real, evidence-backed timeline: request → agent
run → tool calls → approval → verification. This is "dashboards trace
one goal" satisfied as a real feature; a general metrics/alerting
dashboard (Grafana, an OTEL collector) needs a real observability
backend this environment has never had access to (`OTEL_EXPORTER_OTLP_ENDPOINT`
has been blank in `.env.example` since Milestone 0).

## Runbooks and the production-readiness report

`docs/runbooks/*.md` — real, grounded in the actual entities and
mechanisms already built (a dead-lettered `AgentJob`'s real fields, a
`ConnectorSyncState`'s real `ERROR` status, the real revoke/disconnect
paths §18/§79 already ship) rather than generic operations boilerplate.
`docs/PRODUCTION_READINESS.md` is generated from real, current evidence
— actual test/lint/build status at the time it's written, cross-referenced
against the "Known gaps carried forward" list `docs/CURRENT_TASK.md` has
maintained since Milestone 11 — not a manually checked box list.

## Explicitly not done

- A real observability backend (structured log aggregation, distributed
  tracing, metrics dashboards, alerting) — no such infrastructure is
  reachable from this environment. Correlation IDs, audit entries, and
  the goal-trace read path are real; shipping them to Grafana/an OTEL
  collector needs a deployed target this environment has never had.
- The full 8-level budget hierarchy (organization/employee/goal/skill/
  model/connector/daily/monthly) — one new real level
  (`OrganizationBudget`, monthly, request-count) is added; the rest
  would need either more granular cost attribution (blocked on the same
  token-usage gap) or scope this milestone's own exit condition doesn't
  require to be satisfied.
- Cost-based budget enforcement anywhere — every budget check in this
  codebase, old and new, is request-count only, honestly, for the same
  reason since Milestone 12 found the gap.
- A 30-50 scenario evaluation dataset with a full CI regression *report*
  (pass/fail thresholds surfaced as a dashboard) — the scenarios
  themselves are real vitest tests CI already runs; a dedicated
  eval-report UI is not built.
- Malware/malicious-file scanning — no scanning engine or service is
  configured anywhere in this codebase; upload validation (§52, already
  real) checks MIME type and size, not content safety.
- Load testing — no environment capable of generating or measuring real
  concurrent load is available here.

# 82. Production Agent Runtime Closure (Milestone 21)

Milestone 21 of a new, separate plan (`docs/milestones/PulseOS_10_of_10_Execution_Plan.md`)
— a 6-milestone (21-26) arc distinct from the 13-20 AI-workforce arc
this document's §74-81 cover. Its own framing: raise agent execution
reliability from "strong prototype" to "no known P0/P1 runtime
correctness defect," by closing real concurrency, delivery and
idempotency gaps in the durable runtime (§76, Milestone 15) *before*
any further product/visual work in Milestones 23-26. The full plan
document lists five work items; this section records what each
concretely means in this codebase and, per this project's standing
practice, the real cut between what's built now and what genuinely
needs infrastructure this environment doesn't have.

## What this environment can and cannot prove

Every gap this milestone closes is closed with real code, exercised by
real tests — but two of the plan's own acceptance criteria are
infrastructure-bound the same way every "unverified live" adapter in
this codebase already is (§53 and gap #5 in `docs/CURRENT_TASK.md`):

- **"Firestore transactional concurrency test with at least 20 racing
  lease attempts"** — no Java runtime exists here, so the Firestore
  emulator has never run (gap #2, unchanged since Milestone 1). The
  concurrency proof this milestone ships instead runs against
  `InMemoryAgentJobRepository`, and it is a *real* proof, not a
  placebo: Node's event loop only interleaves at `await` boundaries,
  so a critical section with no `await` inside it (the in-memory
  lease/enqueue implementations below) genuinely cannot be raced by
  concurrent callers, the same way the *old* code — a separate
  `listEligibleForLease` read followed by a separate `update` write,
  two independent `await` points — genuinely *could* be raced. The
  Firestore implementation gets the equivalent transactional guarantee
  (`runTransaction`, same primitive `FirestoreOrganizationRepository.
  createWithOwner`'s slug-lock already uses for uniqueness) but that
  path is unverified live, honestly, like every other real Firestore
  code path in this codebase.
- **"72-hour staging soak," live OIDC verification against a real
  Cloud Tasks push, live Jira/GitHub idempotent-write proof** — all
  need a deployed environment (Cloud Run, Cloud Tasks, a real GitHub
  App/Jira OAuth app) nothing here has credentials for. The code for
  each is real and independently tested; the live proof is named as
  still-open in `docs/CURRENT_TASK.md`, not faked.

## 1. Atomic leasing

The real bug: `runWorkerOnce` peeked one candidate via
`listEligibleForLease` (a plain query) and only *later* leased it via
a separate `update` call — two `await`-separated steps, so two workers
racing `runWorkerOnce` concurrently could both pass the peek before
either finished the write, and the second `update` would silently
clobber the first (last-write-wins, no lease-ownership check on the
write itself). `AgentJobRepository` gains one new method:

```ts
tryLease(jobId: string, now: Date, leaseOwner: string, leaseDurationMs: number, attemptId: string): Promise<AgentJob | null>
```

It re-verifies eligibility (`isEligibleToLease`) against the *current*
stored state of that specific job — not the possibly-stale peeked
copy — and only then writes the lease, atomically with the check.
`runWorkerOnce` keeps its existing peek-then-check-budget-then-lease
shape (so the pause check, §4 below, and the two existing budget
checks stay exactly where they already were, still cheap reads before
ever taking a lease) but the final lease step is now this one atomic
call instead of a bare `update`; if it returns `null` — another worker
won the race, or the lease already expired again — `runWorkerOnce`
returns `null` for this cycle exactly as it already does when nothing
is eligible, and the next poll simply tries again. In-memory: the
whole find-check-mutate sequence has no `await` in it, so it is
atomic by the event-loop argument above. Firestore:
`db.runTransaction` re-reads the doc, re-checks eligibility, writes
the lease fields — the same shape as the existing slug-lock pattern.

## 2. Atomic idempotent enqueue

The same class of bug, one layer up: `enqueueAgentJobForContext` did
`findByIdempotencyKey` (read) then `create` (write) as two separate
`await`s — two concurrent enqueue calls for the same real-world event
(e.g. a retried API call) could both pass the read before either
finished the write, producing two `AgentJob`s for one idempotency key.
`AgentJobRepository` gains:

```ts
createIfAbsentByIdempotencyKey(ctx: TenantContext, job: AgentJob): Promise<AgentJob>
```

Returns the job that actually ended up stored for that key — the
newly created one, or the one a racing caller already created.
In-memory: one synchronous check-then-set, no `await` between them.
Firestore: a `runTransaction` over a lock document keyed by
`${organizationId}:${idempotencyKey}` in a new `agentJobIdempotencyKeys`
collection, `tx.create`d alongside the job document itself inside the
same transaction — the exact pattern `organizationSlugs` already uses
for slug uniqueness, applied here to the same idempotency-key field
this codebase has always described as authoritative (§76) but never
actually enforced at the storage layer.

## 3. Pause prevents leasing

`AgentDefinition.status === 'PAUSED'` previously only blocked *new*
assignment creation (`coding-orchestrator.ts`'s activation check) — an
already-queued job for a since-paused employee still ran. `runWorkerOnce`
now resolves `payload.agentDefinitionId`'s current `AgentDefinition`
(when the job has one) right after the existing budget checks, before
ever calling `tryLease`; a `PAUSED` (or missing/retired) definition
leaves the job `QUEUED` untouched, same "return `null`, try again next
poll" shape as a budget miss. Already-`RUNNING` work is not
interrupted mid-flight — pausing stops the *next* lease, not a
checkpointed run in progress, the same "finish safely" policy the plan
document itself offers as one acceptable option.

## 4. Automatic escalation on dead-letter — scoped to goal-delegated jobs

When `failAgentJobAttempt` exhausts `maxAttempts` and the job becomes
`DEAD_LETTERED`, `runWorkerOnce` now calls the existing `raiseEscalation`
(§75, unchanged, no new permission surface — it already does not
`authorize()`, since it is a side effect of an already-authorized
action) whenever `job.correlationId` resolves to a real `Goal`. This
covers exactly the case Milestone 14 built `Escalation` for:
`plannedTask.execute` jobs, whose `correlationId` is always a goal id
(`goal-service.ts`'s own enqueue call). It deliberately does **not**
cover `codingAssignment.execute` jobs, whose `correlationId` is a
`WorkItem` id, not a goal — `Escalation` requires a real `goalId`
(§75's own schema), and a standalone coding assignment (QA-initiated,
not part of an approved goal plan) may have none. A dead-lettered
coding job's failure is not silent — the `CodingRun` itself already
carries a real terminal status the Workforce/QA activity panels
already surface (§80) — but it does not yet produce a formal
`Escalation` the way a goal-delegated job does. A real, named gap, not
a silent one: closing it needs either a `WorkItem`-scoped escalation
shape or a broader `Escalation.goalId` relaxation, either a real
schema decision for a future pass, not a safe change to make as a side
effect of this one.

**Policy-driven replanning, more broadly, is deliberately not built
beyond this.** The plan's other three triggers — employee unavailable,
skill unavailable, budget exhausted — already raise a real, human-
resolved `Escalation` at *planning* time (`goal-service.ts`, Milestone
14, unchanged); what this milestone adds is the missing fourth
trigger, dead-lettered-at-*runtime*. An automatic system-driven
re-plan (rather than a human resolving the escalation and re-approving)
is a real product decision this codebase's whole approach argues
against by default: every consequential write in this system already
routes through a human approval (§22), and a system that silently
re-plans and re-assigns failed work risks a thrash loop with no human
checkpoint. `resolveEscalationForContext` (§80, already wired into the
Workforce/Goals UI) is the real, existing human-in-the-loop path for
every escalation this milestone raises.

## 5. Queue wiring stays real but stays a local no-op by design

`enqueueAgentJobForContext` gains an optional `queue?: QueueProvider`
dependency (optional, not required — the standalone-deps-shaped
pattern used throughout §74-81, since making it required would ripple
into every test that builds `AgentJobServiceDeps`) and calls
`queue.enqueue(...)` once, immediately after the job is durably
persisted — never before. `CloudTasksQueueProvider.enqueue` now sets a
deterministic Cloud Tasks task name derived from the job id
(`${queue path}/tasks/agentJob-${jobId}`) and treats the resulting
`ALREADY_EXISTS` error as successful idempotent delivery rather than a
failure, so a retried enqueue call (the caller's own retry, or a
redelivered approval-resume) cannot create two pushes for one job.

**No separate "outbox" record was built, because the job document
already *is* the outbox record.** The plan's own concern — a crash
between persistence and queue delivery stranding a job — is already
structurally impossible here: `deps.agentJobs.create(...)` (or
`createIfAbsentByIdempotencyKey`) always completes and leaves the job
`QUEUED` *before* `queue.enqueue()` is ever called; if the process
dies before, during, or after that call, the job is already sitting
`QUEUED` in the repository, and `listEligibleForLease`'s existing
poll-based scan finds it regardless of whether any push was ever
delivered. `InProcessQueueProvider` (local development, unchanged
since Milestone 15) stays an intentional no-op for exactly this
reason — there is no separate worker process here to wake, so the
poll loop is the only real delivery mechanism this environment ever
exercises; `CloudTasksQueueProvider` becomes a real *optimization*
(lower latency than waiting for the next poll tick) on top of a
recovery guarantee that does not depend on it succeeding.

## 6. OIDC verification, real code, unverified live

`packages/events` gains `verifyCloudTasksOidcToken` (using
`google-auth-library`'s `OAuth2Client`, added as an explicit
dependency rather than relying on hoisting — the same correctness fix
Milestone 20 already made once for `@pulseos/integrations-coding-runtime`,
§81) — validates issuer (`accounts.google.com`), audience (the
worker URL), signature and expiry, and checks the token's `email`
claim against the configured service-account identity. The worker
route (`POST /api/workers/agent-jobs`) now requires OIDC verification
whenever `CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL` is configured — a real
production deployment sets it and gets full verification; this
environment, and any local-development run, has it unset and falls
back to the existing shared-secret `timingSafeEqual` bearer check,
clearly separated (a distinct code path, not a weaker default silently
applied in production) rather than removed, since there is no way to
verify a real Google-signed token without a real Cloud Tasks push to
test against.

## 7. External-write idempotency

`JiraCloudService.createIssue` and `GitHubAppService.createPullRequest`
previously had no retry protection beyond the one-human-click
`Approval` gate — a redelivered webhook or a resumed job re-running an
already-completed step could create a second Jira issue or a second
PR. Both now accept an idempotency key and check a small stored-key
record (real for the mock adapters that actually run here;
`JiraCloudService`/`GitHubAppService` carry the same check, unverified
live like every other real call either makes) before writing, keyed to
the same `AgentJob.idempotencyKey`/`CodingRun.id` values already
flowing through the system.

## Explicitly not done this milestone

- Meeting/document upload idempotency (`docs/CURRENT_TASK.md` gap
  #11) — still open. Lower risk than the external-write case above:
  nothing in this codebase auto-retries `POST .../documents` or
  `POST .../meetings` today, unlike a Cloud Tasks-redelivered job or a
  webhook. A real, scoped follow-up, not silently dropped.
- The 72-hour staging soak, live OIDC round-trip, and the 20-way
  *real-Firestore* concurrency test — all infrastructure-bound, named
  above and in `docs/CURRENT_TASK.md`, not faked with a shorter or
  fake substitute standing in for the real thing.
- Full policy-driven replanning for all four triggers — three already
  had a real, human-resolved path since Milestone 14; this milestone
  adds the fourth (dead-letter) for goal-delegated jobs specifically,
  reasoned through above, and does not build an autonomous re-plan
  loop for any of the four.
