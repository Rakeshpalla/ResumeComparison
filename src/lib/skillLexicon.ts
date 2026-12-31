/**
 * Words that mean the same thing, used by the rule-based scoring (ruleScoring.ts).
 *
 * SAME_MEANING: one line per skill, terms separated by "|". The first term is the skill's name.
 * RELATED: skills that are close but not the same. Having one earns part of the credit for another.
 *
 * Terms are matched as whole words, ignoring case and simple plurals.
 */
const SAME_MEANING = `
backend|back-end|back end|server-side|server side|microservices|microservice
frontend|front-end|front end|client-side|user interfaces
api|apis|rest|restful|graphql|grpc|service contracts|web services|openapi
distributed systems|microservices|event-driven|event driven|high-throughput
message queues|message queue|kafka|rabbitmq|sqs|kinesis|pub/sub|pubsub|msk|activemq|stream processing|event streaming
go|golang
java|spring boot|jvm
kotlin
python|django|flask|fastapi
javascript|js|ecmascript
typescript|ts
node.js|nodejs|node|express.js
react|react.js|reactjs|next.js
angular|angularjs
vue|vue.js
c#|.net|asp.net|dotnet
c++
ruby|ruby on rails|rails
php|laravel|symfony
rust
scala
swift|swiftui
relational database|relational databases|postgresql|postgres|mysql|sql server|mssql|oracle database|mariadb|rds|aurora
sql|postgresql|postgres|mysql|sql server|bigquery|snowflake|redshift|t-sql|pl/sql
nosql|mongodb|dynamodb|cassandra|couchbase|redis
aws|amazon web services|ec2|s3|lambda|eks|ecs|rds
gcp|google cloud|google cloud platform|gke|bigquery
azure|microsoft azure|aks
cloud infrastructure|cloud|aws|gcp|azure|google cloud|terraform|eks|gke|aks
containers|container|containerized|docker|kubernetes|k8s|eks|gke|aks|ecs|helm|openshift
kubernetes|k8s|eks|gke|aks|helm|openshift
infrastructure as code|terraform|cloudformation|pulumi|ansible
ci/cd|cicd|continuous integration|continuous delivery|continuous deployment|jenkins|github actions|gitlab ci|argocd|circleci
observability|opentelemetry|prometheus|grafana|datadog|new relic|splunk|tracing
slo|slos|sli|slis|error budgets|error budget|service level objectives|uptime|on-call|on call
latency|p99|p95|response time|performance tuning
incident management|incident reviews|incident response|postmortems|post-mortems|on-call
unit testing|automated testing|test automation|selenium|cypress|pytest|junit|playwright
machine learning|ml|deep learning|tensorflow|pytorch|scikit-learn|predictive models|predictive modelling|predictive modeling
artificial intelligence|ai|llm|llms|generative ai|nlp|natural language processing|computer vision
data pipelines|data pipeline|etl|elt|airflow|dbt|data engineering|spark
statistics|statistical|regression|hypothesis testing|forecasting|r programming|sas|spss
a/b testing|a/b tests|a/b test|experimentation|experiments|split tests|split testing|controlled tests
dashboards|dashboard|tableau|power bi|looker|qlik|data visualization|data visualisation|data studio|metabase|superset|reports|reporting
excel|spreadsheets|spreadsheet|pivot tables|vlookup|google sheets|power query
analytics|data analysis|data analyst|amplitude|mixpanel|google analytics|ga4|usage data|cohort analysis|funnel analysis|insights
product management|product manager|product owner|product lead|product ownership|product strategy
roadmap|roadmaps|backlog|prioritisation|prioritization|prioritise|prioritize|priorities|release plan|release planning|sequencing
discovery|customer interviews|user interviews|discovery interviews|user research|customer research|usability testing|usability|customer calls
requirements|requirement|user stories|user story|acceptance criteria|prd|prds|product specs|specifications|specs
agile|scrum|kanban|sprint|sprints|sprint planning|jira|two-week iterations|iterations|standups
b2b|business customers|enterprise customers|enterprise|mid-market|business-to-business|corporate clients
saas|software as a service|subscription software|cloud software|b2b software
launch|launches|go-to-market|gtm|product launch|rollout|rolled out|released|shipped
pricing|packaging|price|monetisation|monetization
integrations|integration|connectors|connector|webhooks|partner api
erp|sap|netsuite|oracle erp|oracle fusion|dynamics 365|microsoft dynamics|sage|sage intacct|workday financials|jd edwards|epicor
crm|salesforce|hubspot|pipedrive|zoho crm|dynamics crm
fintech|payments|payment|banking|ledger|settlement|card processing|authorization rail
ux|user experience|ux design|product design|figma|wireframes|prototyping|interaction design
graphic design|photoshop|illustrator|indesign|adobe creative suite|adobe creative cloud|canva
seo|search engine optimization|search engine optimisation|organic search|organic traffic|semrush|ahrefs|keyword research
paid media|paid search|paid social|ppc|sem|google ads|meta ads|facebook ads|linkedin ads|adwords|performance marketing|paid acquisition|paid campaigns
email marketing|email campaigns|lifecycle marketing|mailchimp|klaviyo|marketo|drip campaigns|nurture|marketing automation|newsletter
content marketing|content strategy|copywriting|blog|editorial|content calendar
social media|instagram|tiktok|facebook|linkedin|community management
campaigns|campaign|marketing campaigns
conversion|conversion rate|cro|landing pages|landing page|lead generation|demand generation|cost per acquisition|cpa bid|cost per lead|roas|return on ad spend
brand|branding|brand management|brand awareness
marketing budget|media budget|ad spend|media spend|advertising budget
sales|selling|business development|account executive|revenue|new business|commercial
quota|quotas|sales target|sales targets|target attainment|attainment|revenue target|revenue targets|over target|of target|against target
pipeline|sales pipeline|forecast|forecasts|forecasting|deal reviews|funnel
territory|territories|region|regional|area manager|district
key accounts|key account|account management|strategic accounts|major accounts|client relationships|customer relationships|accounts
negotiation|negotiate|negotiated|negotiating|contract terms|closed deals|contracts
coaching|coach|coached|mentor|mentored|mentoring|trained|training|ride-alongs|one-to-ones|1:1s|precept|precepted|preceptor|onboarding
team leadership|people management|managed a team|led a team|lead a team|line management|direct reports|supervised|supervise|supervising|supervisor|supervision|team of|team lead|crew of|headed
hiring|recruiting|recruitment|talent acquisition|recruited|hired|sourcing candidates|staffing
accounting|accountant|bookkeeping|general ledger|gl
month-end close|month end close|monthly close|close process|month-end|financial close|year-end close|close cycle|closing cycle|books closed|period-end|period end|close calendar|close the books
reconciliation|reconciliations|reconcile|reconciled|reconciling|tie-outs|tie out
journal entries|journal entry|journals|accruals|accrual|prepaids|adjusting entries
financial statements|financial reporting|balance sheet|income statement|profit and loss|p&l|cash flow statement|reporting package|reporting packages
gaap|us gaap|ifrs|asc 842|asc 606|accounting standards
audit|audits|auditor|auditors|external audit|pbc|audit fieldwork
cpa|certified public accountant|chartered accountant|ca qualified|acca|cma
intercompany|consolidation|consolidations|consolidated|multi-entity|eliminations
sox|sarbanes-oxley|internal controls|internal control|control testing
public accounting|big four|big 4|deloitte|kpmg|pwc|ernst & young|assurance
accounts payable|ap|vendor invoices|invoice processing
accounts receivable|ar|collections|billing
budgeting|budget|budgets|fp&a|financial planning|variance analysis|cost control|cost management
financial modelling|financial modeling|valuation|dcf|financial analysis
payroll|adp|paychex|gusto
tax|taxation|tax returns|vat
nurse|nursing|registered nurse|rn|staff nurse
nursing license|rn license|registered nurse license|licensed rn|license active|active license|registered nurse license|rn licence|nmc
intensive care|icu|micu|sicu|cvicu|critical care|critically ill|intensivist|intensivists
ventilation|ventilator|ventilators|mechanical ventilation|vent weaning|vent|bipap|niv|peep|extubation
infusions|infusion|drips|drip|vasoactive|vasopressors|vasopressor|norepinephrine|titrate|titrated|titrating|titration
hemodynamics|hemodynamic|haemodynamic|arterial line|arterial lines|central line|central lines|central venous|swan-ganz
bls|basic life support|cpr
acls|advanced cardiac life support|als provider
ccrn|critical care certification
crrt|ecmo|continuous renal replacement
charge nurse|preceptor|precept|precepted
patient care|patient|patients|bedside|bedside care|clinical care
handoff|handoffs|handover|rounds|interdisciplinary|multidisciplinary
electronic health records|ehr|emr|epic|cerner|meditech|patient charting
medication administration|medications|medication|pharmacology
families|family|goals-of-care|goals of care|family meetings
warehouse|warehousing|distribution center|distribution centre|fulfillment center|fulfilment centre|fulfillment|fulfilment|dc operations|logistics site
inventory|stock|inventory control|inventory accuracy|cycle counts|cycle counting|stock counts|stock accuracy|stocktake|shrink|shrinkage
picking|pick|picks|packing|pack|order picking|putaway|put-away|replenishment|order fulfilment|order fulfillment
shipping and receiving|receiving|shipments|dispatch|inbound|outbound|dock|loading|goods-in|goods in|despatch|freight
wms|warehouse management system|warehouse management systems|manhattan|blue yonder|korber|sap ewm|highjump|red prairie|rf scanners|rf scanning
forklift|forklifts|reach truck|fork truck|lift truck|powered industrial trucks|material handling equipment|pallet jack
workplace safety|safety|osha|health and safety|toolbox talks|safety talks|near-miss|near miss|recordable|recordables|incident rate|iosh|nebosh|hse
lean|six sigma|5s|kaizen|continuous improvement|process improvement|process improvements|green belt|black belt|gemba
shift|shifts|rota|scheduling|schedules|labor planning|labour planning|rostering|schedule
kpi|kpis|metrics|performance metrics|productivity|throughput|scorecard|units per hour|on-time shipping
supply chain|logistics|procurement|purchasing|sourcing|vendor management|transportation|3pl
human resources|hr|people operations|people ops|people team|people partner|people & culture|people and culture|hrbp|hr business partner
employee relations|er cases|er case|grievances|grievance|investigations|workplace investigations|disciplinary|disciplinaries|employee concerns|conflict resolution
performance management|performance reviews|performance review|review cycle|improvement plans|calibration|appraisals|talent reviews|feedback cycles
employment law|labor law|labour law|employment legislation|fmla|ada|flsa|eeo|title vii|leave law|compliance
workforce planning|headcount planning|headcount|organization design|organisation design|organizational design|org design|succession planning|succession|restructuring|restructure|reorganisation|reorganization
change management|organizational change|organisational change|transformation|reorganization
employee engagement|engagement|retention|attrition|turnover|pulse surveys|pulse survey|engagement survey
compensation|benefits|total rewards|pay bands|salary bands|pay review|merit cycle
hris|workday|bamboohr|successfactors|hibob|ultipro|ukg|peoplesoft
hr certification|shrm-cp|shrm-scp|shrm|phr|sphr|cipd|hrci
stakeholder management|stakeholders|stakeholder|business leaders|senior leaders|executives|leadership team|department heads|cross-functional|cross functional|directors
civil engineering|civil engineer|highway engineer|roadway engineer|infrastructure engineer
highway design|highways|highway|roadway|roadways|road design|carriageway|road|roads|interchange|interchanges|corridor|junction|pavement|alignment|alignments
civil 3d|autocad civil 3d|openroads|microstation|inroads|bentley openroads|12d|autocad|cad
drainage|stormwater|storm water|hydraulic|hydrology|suds|culvert|culverts|hec-ras
professional engineer|pe license|pe licence|licensed pe|chartered engineer|ceng|incorporated engineer|professional engineering license|registered professional engineer
transport standards|aashto|dmrb|state dot|dot standards|department of transportation|fhwa|mutcd|design manual
construction|site supervision|contractors|contractor|construction phase|site inspections|resident engineer|construction administration
earthworks|grading|geotechnical|soils|cut and fill
traffic|traffic engineering|traffic modelling|traffic modeling|traffic management|synchro|vissim
plans and specifications|specifications|drawings|plan sets|plan set|tender documents|bid documents|contract documents|psande|ps&e
cost estimates|cost estimate|estimating|quantities|quantity takeoffs|quantity takeoff|estimates
permitting|permits|permit|environmental review|nepa|planning approvals|utility coordination|utilities
structural engineering|structural|bridges|bridge|reinforced concrete|steel design
mechanical engineering|solidworks|hvac|cad design|thermodynamics
electrical engineering|plc|circuit design|power systems
manufacturing|production line|assembly line|plant|cnc|machining
quality assurance|qa|quality control|qc|iso 9001|inspection|inspections
project management|project manager|pmp|prince2|project plans|project planning|project delivery|programme management|program management
risk management|risk assessment|risk assessments|mitigation
customer service|customer support|client service|help desk|helpdesk|zendesk|tickets|call center|call centre|contact centre
customer success|renewals|renewal|upsell|churn|account health
teaching|teacher|classroom|lesson plans|lesson planning|curriculum|instruction|pupils|students
special education|iep|ieps
teaching license|teaching certificate|qts|teaching credential|state certification
legal|paralegal|attorney|lawyer|litigation|counsel|solicitor|legal research
contract review|contract drafting|contract negotiation|contract management
administration|administrative|office management|office manager|executive assistant|calendar management|receptionist|clerical
hospitality|hotel|restaurant|front of house|food service|catering
culinary|chef|kitchen|menu|food safety|haccp|servsafe
retail|store manager|store|merchandising|point of sale|pos
security|cybersecurity|information security|infosec|penetration testing|siem|soc 2|iso 27001
networking|network|cisco|ccna|firewalls|routers|lan/wan
systems administration|linux|windows server|active directory|vmware|sysadmin
truck driving|driver|cdl|hgv|delivery driver
research|clinical trials|laboratory|lab|publications|assays
writing|technical writing|documentation|editing|proofreading
`;

const RELATED = `
backend|distributed systems|api|java|python|go|node.js|c#|kotlin|ruby|php
frontend|react|angular|vue|javascript|typescript
go|java|python|kotlin|c#|rust|scala|c++|node.js|ruby
aws|gcp|azure|cloud infrastructure
relational database|sql|nosql
machine learning|statistics|artificial intelligence
dashboards|analytics|excel|sql
roadmap|requirements|discovery|agile
seo|content marketing|paid media
paid media|social media|conversion|campaigns
email marketing|crm|content marketing
quota|sales|pipeline|key accounts
accounting|financial statements|accounts payable|accounts receivable
month-end close|reconciliation|journal entries
public accounting|audit
intensive care|patient care|hemodynamics
nursing license|nurse
bls|acls
ventilation|intensive care
warehouse|shipping and receiving|picking|supply chain|inventory
lean|quality assurance|kpi
human resources|hiring|employee relations|payroll
employee relations|performance management|employment law
workforce planning|change management
civil engineering|structural engineering|construction
highway design|drainage|traffic|earthworks
team leadership|coaching|hiring
project management|risk management|stakeholder management
customer success|customer service|key accounts
`;

const rows = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => line.split("|").map((t) => t.trim()).filter(Boolean));

export const SKILLS = rows(SAME_MEANING).map(([name, ...others]) => ({ name, terms: [name, ...others] }));

export const RELATED_SKILLS = new Map<string, Set<string>>();
for (const group of rows(RELATED)) {
  for (const a of group) {
    const set = RELATED_SKILLS.get(a) ?? new Set<string>();
    group.forEach((b) => b !== a && set.add(b));
    RELATED_SKILLS.set(a, set);
  }
}
