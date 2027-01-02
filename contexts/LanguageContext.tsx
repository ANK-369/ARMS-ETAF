
import React, { createContext, useState, useContext, useEffect, ReactNode, PropsWithChildren } from 'react';

type Language = 'en' | 'am';

type Translations = {
  [key: string]: {
    en: string;
    am: string;
  }
};

export const dictionary: Translations = {
  // --- GENERAL ---
  dashboard: { en: "Dashboard", am: "ዋና ገጽ" },
  income: { en: "Income", am: "ገቢ" },
  expenditure: { en: "Expenditure", am: "ወጪ" },
  store: { en: "Store & Inventory", am: "ግምጃ ቤት" },
  audit: { en: "Audit Center", am: "ኦዲት ማዕከል" },
  notebook: { en: "Notebook", am: "ማስታወሻ" },
  search: { en: "Search & AI", am: "ፍለጋ እና AI" },
  editor: { en: "Data Editor", am: "ዳታ ማስተካከያ" },
  about: { en: "About Creator", am: "ስለ አዘጋጁ" },
  logout: { en: "Logout", am: "ውጣ" },
  login: { en: "Login", am: "ግባ" },
  username: { en: "Username", am: "መለያ ስም" },
  password: { en: "Password", am: "የይለፍ ቃል" },
  authenticate: { en: "AUTHENTICATE", am: "አረጋግጥና ግባ" },
  accessDenied: { en: "Invalid Credentials. Access Denied.", am: "የተሳሳተ መረጃ። መግባት አይችሉም።" },
  systemName: { en: "Auditing & Ration Management System", am: "የኦዲት እና ሬሽን አስተዳደር ሲስተም" },
  restrictedAccess: { en: "RESTRICTED ACCESS • ETHIOPIAN AIR FORCE", am: "የተገደበ መዳረሻ • የኢትዮጵያ አየር ኃይል" },
  initializing: { en: "Initializing Command Center...", am: "ሲስተሙን በማስጀመር ላይ..." },

  // --- PASSWORD RECOVERY & SYSTEM SETTINGS ---
  successAlert: { en: "Success Alert", am: "የስኬት ማሳሰቢያ" },
  accountRecoveryTerminal: { en: "Account Recovery Terminal", am: "የመለያ መልሶ ማግኛ ተርሚናል" },
  verifyIdentityChallenge: { en: "Verify your identity by answering the security challenge configured on this machine.", am: "በዚህ ኮምፒውተር ላይ የተቀመጠውን የደህንነት ጥያቄ በመመለስ ማንነትዎን ያረጋግጡ።" },
  securityQuestion: { en: "Security Question", am: "የደህንነት ጥያቄ" },
  yourAnswer: { en: "Your Answer", am: "የእርስዎ መልስ" },
  enterSecurityResponse: { en: "Enter security response...", am: "የደህንነት መልስዎን እዚህ ያስገቡ..." },
  verifyResponse: { en: "Verify Response", am: "መልስን አረጋግጥ" },
  identityConfirmed: { en: "Identity Confirmed", am: "ማንነት ተረጋግጧል" },
  setNewCredential: { en: "Set a new administrative security credential for your command terminal.", am: "ለተርሚናልዎ አዲስ የአስተዳዳሪ የደህንነት ይለፍ ቃል ያስቀምጡ።" },
  newPasswordLabel: { en: "New Password", am: "አዲስ የይለፍ ቃል" },
  confirmNewPasswordLabel: { en: "Confirm New Password", am: "አዲሱን የይለፍ ቃል ያረጋግጡ" },
  saveNewPassword: { en: "Save New Password", am: "አዲሱን የይለፍ ቃል አስቀምጥ" },
  forgotPassword: { en: "Forgot Password?", am: "የይለፍ ቃል ረሱ?" },
  systemAccessAndAiConfig: { en: "System Access & AI Configuration", am: "የሲስተም መግቢያ እና የAI ቅንጅቶች" },
  changeAdminCredentials: { en: "Change Administrative Credentials", am: "የአስተዳዳሪ መግቢያ መረጃን ይቀይሩ" },
  updateAccessParams: { en: "Update system access parameters for terminal logins.", am: "ለትእዛዝ ተርሚናል መግቢያ የደህንነት መለኪያዎችን ያሻሽሉ።" },
  leaveEmptyKeepCurrent: { en: "Leave empty to keep current", am: "አሁን ያለውን ለማቆየት ባዶ ይተውት" },
  securityRecoveryQuestion: { en: "Security Recovery Question", am: "ደህንነትን መልሶ ማግኛ ጥያቄ" },
  recoveryQuestionPlaceholder: { en: "e.g. Name of your first pet?", am: "ለምሳሌ የፊተኛው የቤት እንስሳዎ ስም?" },
  recoveryAnswer: { en: "Recovery Answer", am: "መልሶ ማግኛ መልስ" },
  updateRecoveryAnswerPlaceholder: { en: "Update recovery answer response", am: "የመልሶ ማግኛ ምላሽን ያሻሽሉ" },
  updateAccessCredentials: { en: "Update Access Credentials", am: "የመግቢያ መረጃን ያሻሽሉ" },
  geminiAiEngineApiKey: { en: "Gemini AI Engine API Key", am: "የGemini AI ሞተር API ቁልፍ" },
  geminiApiKeyDesc: { en: "Add your custom Gemini API key to power intelligent auditing and the chat assistant.", am: "የላቀ ኦዲት እና የውይይት ረዳቱን ለማንቀሳቀስ የእርስዎን Gemini API ቁልፍ እዚህ ያስገቡ።" },
  geminiApiKeyLabel: { en: "Gemini API Key", am: "የGemini API ቁልፍ" },
  geminiApiKeyPlaceholder: { en: "AI Studio API Key (reverts to default if empty)", am: "የAI Studio API ቁልፍ (ባዶ ከሆነ ወደ ቀድሞው ይመለሳል)" },
  saveApiKey: { en: "Save API Key", am: "የAPI ቁልፍ አስቀምጥ" },
  testCore: { en: "Test Core", am: "የሙከራ ጥያቄ" },
  sendTestMessageTooltip: { en: "Send test message to check key validity", am: "የቁልፉን ትክክለኛነት ለማረጋገጥ የሙከራ መልዕክት ይላኩ" },

  // --- SECTION HEADERS ---
  financials: { en: "Financials", am: "ፋይናንስ" },
  logistics: { en: "Logistics", am: "ሎጅስቲክስ" },
  system: { en: "System", am: "ሲስተም" },

  // --- ACTIONS ---
  save: { en: "Save", am: "አስቀምጥ" },
  saveChanges: { en: "Save Changes", am: "ለውጦችን አስቀምጥ" },
  cancel: { en: "Cancel", am: "ሰርዝ" },
  edit: { en: "Edit", am: "አስተካክል" },
  delete: { en: "Delete", am: "አጥፋ" },
  print: { en: "Print", am: "ፕሪንት" },
  export: { en: "Export", am: "ኤክስፖርት" },
  import: { en: "Import", am: "ኢምፖርት" },
  backup: { en: "Backup", am: "ባካፕ" },
  restore: { en: "Restore", am: "መልስ" },
  confirm: { en: "Confirm", am: "አረጋግጥ" },
  add: { en: "Add", am: "ጨምር" },
  analyze: { en: "Analyze", am: "ተንትን" },
  close: { en: "Close", am: "ዝጋ" },
  download: { en: "Download", am: "አውርድ" },
  upload: { en: "Upload", am: "ጫን" },
  reset: { en: "Reset", am: "ባዶ አድርግ" },
  apply: { en: "Apply", am: "ተግብር" },
  dismiss: { en: "Dismiss", am: "አጥፋ" },
  view: { en: "View", am: "ተመልከት" },

  // --- DATA TOOLS & POPUPS ---
  noDataExport: { en: "No data to export", am: "የሚላክ መረጃ የለም" },
  secBlockPart1: { en: "SECURITY BLOCK: File name mismatch! You cannot import", am: "የደህንነት እገዳ፡ የፋይል ስም አይዛመድም!" },
  secBlockPart2: { en: "into the", am: "ወደ" },
  secBlockPart3: { en: "section.", am: "ክፍል ማስገባት አይችሉም።" },
  importFailed: { en: "Failed: File is empty or invalid format.", am: "ስህተት፡ ፋይሉ ባዶ ነው ወይም አጻጻፉ ትክክል አይደለም።" },
  importSuccessPart1: { en: "Success: Imported", am: "ተሳክቷል፡" },
  importSuccessPart2: { en: "new records into", am: "አዳዲስ መዝገቦች ወደ" },
  importSuccessPart3: { en: "!", am: " ገብተዋል!" },
  actionBlocked: { en: "Action Blocked", am: "ተግባሩ ታግዷል" },
  successTitle: { en: "Success", am: "ተሳክቷል" },

  // --- DUPLICATE DETECTION ---
  duplicateDetected: { en: "Duplicate Data Detected", am: "ተመሳሳይ መረጃ ተገኝቷል" },
  duplicateMsg: { en: "The system found an existing entry that matches what you are trying to save.", am: "ለማስገባት የሞከሩት መረጃ በዳታቤዝ ውስጥ አለ።" },
  merge: { en: "Merge (Add Together)", am: "ደምር" },
  createNew: { en: "Create New Entry", am: "ለብቻው መዝግብ" },
  proceedAnyway: { en: "Proceed Anyway", am: "ዝም ብለህ መዝግብ" },
  matchingField: { en: "Matching Field", am: "የተመሳሰለው" },
  
  // --- GITHUB SYNC ---
  githubSync: { en: "GitHub Cloud Sync", am: "GitHub ክላውድ" },
  githubDesc: { en: "Connect to GitHub to automatically backup your database.", am: "ዳታቤዝዎን በራስ-ሰር ባካፕ ለማድረግ ከ GitHub ጋር ያገናኙ።" },
  repoOwner: { en: "Repository Owner (Username)", am: "የሪፖ ባለቤት (መለያ ስም)" },
  repoName: { en: "Repository Name", am: "የሪፖ ስም" },
  filePath: { en: "File Path (e.g., db.json)", am: "የፋይል ስም (ለምሳሌ db.json)" },
  patToken: { en: "Personal Access Token", am: "ሚስጥራዊ ቁልፍ (PAT)" },
  syncEnabled: { en: "Enable Auto-Sync", am: "አውቶማቲክ ባካፕን አብራ" },
  syncNow: { en: "Sync Now", am: "አሁን አገናኝ" },
  githubConnected: { en: "Connected to GitHub", am: "ከ GitHub ጋር ተገናኝቷል" },
  githubError: { en: "Connection Failed", am: "መገናኘት አልተቻለም" },
  pullingData: { en: "Pulling data from GitHub...", am: "መረጃ ከ GitHub በመቀበል ላይ..." },
  pushingData: { en: "Pushing data to GitHub...", am: "መረጃ ወደ GitHub በመላክ ላይ..." },

  // --- HOME PAGE ---
  netPosition: { en: "Net Financial Position", am: "የፋይናንስ ቁመና" },
  totalInflow: { en: "Total Inflow", am: "ጠቅላላ ገቢ" },
  totalOutflow: { en: "Total Outflow", am: "ጠቅላላ ወጪ" },
  dailyAvg: { en: "Daily Averages", am: "ዕለታዊ አማካይ" },
  day: { en: "Day", am: "ቀን" },
  runway: { en: "Cash Runway", am: "የካሽ ዕድሜ" },
  surplusDuration: { en: "Surplus Duration", am: "የካሽ ቆይታ ጊዜ" },
  daysUntilCash0: { en: "Days until cash reaches 0", am: "ገንዘብ እስኪያልቅ የቀሩ ቀናት" },
  days: { en: "Days", am: "ቀናት" },
  manpower: { en: "Manpower", am: "የሰው ኃይል" },
  clickForRoster: { en: "Click for Roster", am: "ዝርዝር ይመልከቱ" },
  salesIncome: { en: "Sales Income", am: "የሽያጭ ገቢ" },
  clickForSales: { en: "Click for Sales Log", am: "የሽያጭ ዝርዝር" },
  storeValue: { en: "Store Value", am: "የግምጃ ቤት ዋጋ" },
  clickForInv: { en: "Click for Inventory", am: "ዕቃ ዝርዝር" },
  refunds: { en: "Refunds", am: "ተመላሽ" },
  clickForLog: { en: "Click for Log", am: "ተመላሽ ዝርዝር" },
  marketVolatility: { en: "Market Price Volatility", am: "የገበያ ዋጋ ንረት" },
  volatilityDescription: { en: "Real-time tracking of item price fluctuations based on purchase history.", am: "በግዢ ታሪክ ላይ የተመሰረተ የዕቃዎች ዋጋ መዋዠቅ ክትትል።" },
  avgPriceHike: { en: "Avg Price Hike", am: "አማካይ ጭማሪ" },
  avgPriceDrop: { en: "Avg Price Drop", am: "አማካይ ቅናሽ" },
  inflation: { en: "Inflation (Price Increase)", am: "የዋጋ ንረት (ጭማሪ)" },
  deflation: { en: "Deflation (Price Decrease)", am: "የዋጋ ቅናሽ" },
  searchTrends: { en: "Search Trends", am: "ዝርዝር ትንታኔ" },
  avgFluctuation: { en: "Average Market Price Fluctuation", am: "አማካይ የገበያ ዋጋ መዋዠቅ" },
  monthly: { en: "Monthly", am: "ወርሃዊ" },
  daily: { en: "Daily", am: "ዕለታዊ" },
  month: { en: "Month", am: "ወር" },
  year: { en: "Year", am: "ዓመተ ምህረት" },
  dateLabel: { en: "Date", am: "ቀን" },
  noTrendData: { en: "No sufficient data to display trends.", am: "በቂ መረጃ የለም።" },
  topExpenses: { en: "Top Expenses", am: "ከፍተኛ ወጪዎች" },
  topIncome: { en: "Top Income Sources", am: "ከፍተኛ ገቢዎች" },
  topIncomeManpower: { en: "Man Power", am: "የሰው ኃይል" },
  expenditureBreakdown: { en: "Expenditure Breakdown", am: "የወጪ ዝርዝር ሁኔታ" },
  incomeBreakdown: { en: "Income Breakdown", am: "የገቢ ዝርዝር ሁኔታ" },
  market: { en: "Market", am: "ገበያ" },
  wage: { en: "Wage", am: "ደመወዝ" },
  operationalExpense: { en: "Others Cost", am: "ልዩ ልዩ ወጪ" },
  recentActivity: { en: "Recent Activity Log", am: "የቅርብ ጊዜ እንቅስቃሴዎች" },
  type: { en: "Type", am: "ዓይነት" },
  description: { en: "Description", am: "ዝርዝር መግለጫ" },
  date: { en: "Date", am: "ቀን" },
  amount: { en: "Amount", am: "መጠን" },
  birr: { en: "Birr", am: "ብር" },
  ethiopianDate: { en: "Ethiopian Date", am: "የኢትዮጵያ ቀን" },
  systemStatus: { en: "System Status", am: "የሲስተም ሁኔታ" },
  dbIntegrity: { en: "Database Integrity Check", am: "የዳታቤዝ ጤንነት" },
  online: { en: "ONLINE", am: "ኦንላይን" },
  rank: { en: "Rank", am: "ማዕረግ" },
  firstName: { en: "First Name", am: "ስም" },
  lastName: { en: "Last Name", am: "የአባት ስም" },
  quantity: { en: "Quantity", am: "ብዛት" },
  totalCost: { en: "Total Cost", am: "ጠቅላላ ዋጋ" },
  item: { en: "Item", am: "ዕቃ" },
  itemName: { en: "Item Name", am: "የዕቃው ስም" },
  inStock: { en: "In Stock", am: "ያለ" },
  estimatedValue: { en: "Est. Value", am: "ግምታዊ ዋጋ" },
  manpowerEntry: { en: "Manpower Entry", am: "የሰው ኃይል መዝገብ" },
  noOptions: { en: "No options available", am: "ምንም አማራጭ የለም" },

  // --- INCOME PAGE ---
  incomeManagement: { en: "Income Management", am: "የገቢ አስተዳደር" },
  incomeSubtitle: { en: "Track payroll, sales, subsidies, and transfers.", am: "ፔይሮል፣ ሽያጭ፣ ድጎማ እና በጀት ያስተዳድሩ።" },
  duplicateCheck: { en: "Duplicate Check Active: Existing entries with same name will be merged.", am: "ተመሳሳይ ስም ያለው መረጃ ካለ ይደመራል።" },
  smartMerge: { en: "Smart Merge: Same items sold on different dates will be tracked separately, but stock averaged.", am: "ተመሳሳይ ዕቃዎች ሲጨመሩ የዋጋ አማካይ ይሰላል።" },
  command: { en: "Command", am: "ኮማንድ" },
  selectCommand: { en: "Select Command", am: "ኮማንድ ይምረጡ" },
  selectRank: { en: "Select Rank", am: "ማዕረግ ይምረጡ" },
  amountBirr: { en: "Amount (Birr)", am: "መጠን (ብር)" },
  startDate: { en: "Start Date", am: "የጀመረበት ቀን" },
  endDate: { en: "End Date", am: "የሚያበቃበት ቀን" },
  itemSold: { en: "Items Sold", am: "የተሸጡ ዕቃዎች" },
  itemSalesEntry: { en: "Item Sales Entry", am: "የዕቃ ሽያጭ መዝገብ" },
  unit: { en: "Unit", am: "መለኪያ" },
  selectUnit: { en: "Select Unit", am: "መለኪያ ይምረጡ" },
  singlePrice: { en: "Single Price", am: "የአንዱ ዋጋ" },
  dateSold: { en: "Date Sold", am: "የተሸጠበት ቀን" },
  subsidyRecord: { en: "Subsidy Record", am: "የድጎማ መዝገብ" },
  subsidyType: { en: "Subsidy Type", am: "የድጎማ ዓይነት" },
  subsidyFinancial: { en: "Financial", am: "የገንዘብ ድጋፍ" },
  subsidyFood: { en: "Food", am: "የምግብ ድጎማ" },
  source: { en: "Source", am: "ምንጭ" },
  dateReceived: { en: "Date Received", am: "የተቀበለበት ቀን" },
  budgetTransfer: { en: "Budget Transfer", am: "የበጀት ዝውውር" },
  amountTransferred: { en: "Amount Transferred", am: "የተላለፈው ገንዘብ" },
  monthFrom: { en: "Transfer From (Month)", am: "ከየትኛው ወር" },
  monthTo: { en: "Transfer To (Month)", am: "ወደ የትኛው ወር" },
  selectMonth: { en: "Select Month", am: "ወር ይምረጡ" },
  confirmSave: { en: "Confirm & Save Transaction", am: "አረጋግጥ እና አስቀምጥ" },

  // --- EXPENDITURE PAGE ---
  expenditureManagement: { en: "Expenditure Management", am: "የወጪ አስተዳደር" },
  expenditureSubtitle: { en: "Track market purchases, wages, and operational costs.", am: "የገበያ ግዢ፣ የሰራተኛ ደመወዝ እና ልዩ ልዩ ወጪዎች።" },
  marketPurchase: { en: "Market Purchase", am: "የገበያ ግዢ" },
  marketMergeMsg: { en: "Same items bought multiple times will be averaged in reports.", am: "ተመሳሳይ ዕቃዎች ሲገዙ ዋጋቸው በአማካይ ይሰላል።" },
  wagePayment: { en: "Wage Payment", am: "የደመወዝ ክፍያ" },
  workerName: { en: "Worker Name", am: "የሰራተኛው ስም" },
  positionJob: { en: "Position / Job", am: "የሥራ መደብ" },
  paymentAmount: { en: "Payment Amount", am: "የክፍያ መጠን" },
  reasonTitle: { en: "Reason / Expense Title", am: "የወጪው ምክንያት / ርዕስ" },
  refundIssuance: { en: "Refund Issuance", am: "ተመላሽ ገንዘብ" },
  refundAmount: { en: "Refund Amount", am: "የተመላሽ መጠን" },
  refundDate: { en: "Stop Date (Refund Date)", am: "የቆመበት ቀን (ተመላሽ ቀን)" },
  confirmExpense: { en: "Confirm Expense", am: "ወጪውን አረጋግጥ" },

  // --- STORE PAGE & GENERAL UNITS ---
  storeData: { en: "Store Data", am: "የግምጃ ቤት መረጃ" },
  itemList: { en: "Item List", am: "የዕቃዎች ዝርዝር" },
  orders: { en: "Orders", am: "ትዕዛዞች" },
  transfers: { en: "Transfers", am: "ዝውውር" },
  foodProgram: { en: "Food Program", am: "የምግብ ፕሮግራም" },
  logisticsAi: { en: "Logistics AI", am: "ሎጅስቲክስ AI" },
  newItem: { en: "New Store Item", am: "አዲስ ዕቃ ወደ ግምጃ ቤት" },
  price: { en: "Price", am: "ዋጋ" },
  recentLogs: { en: "Recent Logs", am: "የቅርብ ጊዜ ምዝገባዎች" },
  last3Days: { en: "(Last 3 Active Days)", am: "(ባለፉት 3 ቀናት)" },
  records: { en: "Records", am: "መዝገቦች" },
  fullHistory: { en: "Full History", am: "ሙሉ ታሪክ" },
  createOrder: { en: "Create Order", am: "ትዕዛዝ መፍጠሪያ" },
  buyer: { en: "Buyer Name", am: "ገዢው ስም" },
  addToCart: { en: "Add to Cart", am: "ወደ ዘንቢል ጨምር" },
  currentCart: { en: "Current Cart", am: "የዘንቢል ይዘት" },
  pendingOrders: { en: "Pending Orders", am: "በሂደት ላይ ያሉ ትዕዛዞች" },
  pending: { en: "Pending", am: "በሂደት ላይ" },
  receive: { en: "Receive", am: "ረከብ" },
  done: { en: "Done", am: "ተጠናቀቀ" },
  newMonthlyTransfer: { en: "New Monthly Transfer", am: "አዲስ የወር ዝውውር" },
  fromMonth: { en: "From Month", am: "ከወር" },
  toMonth: { en: "To Month", am: "ወደ ወር" },
  recentTransfers: { en: "Recent Transfers", am: "የቅርብ ጊዜ ዝውውሮች" },
  weeklyFoodSchedule: { en: "Weekly Food Schedule", am: "ሳምንታዊ የምግብ ፕሮግራም" },
  saveConfig: { en: "Save & Archive", am: "አስቀምጥ እና አርካይቭ አድርግ" },
  saveProgramConfirm: { en: "Do you want to overwrite the current weekly schedule? You can also archive this version for history.", am: "ያለውን ሳምንታዊ ፕሮግራም መቀየር ይፈልጋሉ? ይህን ፕሮግራም እንደ ታሪክ ማስቀመጥም ይችላሉ።" },
  archiveThisVersion: { en: "Archive this version", am: "ይህን ስሪት አርካይቭ አድርግ" },
  archiveNamePlaceholder: { en: "Archive Name (Optional)", am: "የአርካይቭ ስም (አማራጭ)" },
  logisticsTitle: { en: "Logistics Intelligence", am: "የሎጅስቲክስ ትንታኔ" },
  logisticsSubtitle: { en: "AI-Powered Analysis of Stock vs Consumption", am: "በ AI የታገዘ ስቶክ እና ፍጆታ ትንታኔ" },
  currentManpower: { en: "Current Manpower", am: "አሁን ያለ የሰው ኃይል" },
  analyzeStock: { en: "Analyze Stock", am: "ስቶክን ተንትን" },
  autoGenMenu: { en: "Auto-Generate Menu", am: "ሜኑ በራስ-ሰር አዘጋጅ" },
  criticalAlerts: { en: "Critical Alerts", am: "አሳሳቢ ማስጠንቀቂያዎች" },
  purchasingRecs: { en: "Purchasing Recommendations", am: "የግዢ ምክሮች" },
  stockDuration: { en: "Stock Duration Analysis", am: "የስቶክ ቆይታ ትንታኔ" },
  optimizedMenu: { en: "Optimized Menu Preview", am: "የተሻሻለ ሜኑ እይታ" },
  applyMenu: { en: "Apply Menu", am: "ሜኑን ተጠቀም" },
  neuralProcessing: { en: "Neural Processing...", am: "በማስላት ላይ..." },
  awaitingAnalysis: { en: "Awaiting Analysis Request", am: "ትዕዛዝ በመጠበቅ ላይ" },
  storeSubtitle: { en: "Manage inventory, process orders, and schedule food programs.", am: "ስቶክ፣ ትዕዛዝ እና የምግብ ፕሮግራም ያስተዳድሩ።" },
  receiveStock: { en: "Receive Stock", am: "ዕቃ ረከብ" },
  itemOrdered: { en: "Item Ordered", am: "የታዘዘው ዕቃ" },
  reqAmount: { en: "Requested Amount", am: "የተጠየቀው መጠን" },
  actAmount: { en: "Actual Amount Received", am: "የተረከበው መጠን" },
  unitPrice: { en: "Price Per Unit (Birr)", am: "የአንዱ ዋጋ (ብር)" },
  dailyRecipe: { en: "Daily Recipe", am: "የዕለቱ የምግብ አዘገጃጀት" },
  baseManpowerRecipe: { en: "Base Manpower for this Recipe", am: "ለዚህ አዘገጃጀት የታሰበ የሰው ኃይል" },
  addItem: { en: "Add Item", am: "ዕቃ ጨምር" },
  issueRation: { en: "Issue Daily Ration", am: "የዕለቱን ሬሽን አውጣ" },
  currentHeadcount: { en: "Current Headcount (Manpower)", am: "የአሁን የሰው ኃይል ብዛት" },
  calcRecipeMsg: { en: "Calculated based on recipe scaling.", am: "በአዘገጃጀቱ መሰረት የተሰላ" },
  deductList: { en: "Items to Deduct from Inventory", am: "ከስቶክ የሚቀነስ ዕቃ" },
  confirmDeduct: { en: "Confirm & Deduct", am: "አረጋግጥና ቀንስ" },
  itemAddedMsg: { en: "Item added (Merged if duplicate).", am: "ዕቃው ተመዝግቧል (ተመሳሳይ ካለ ተደምሯል)።" },
  deleteItemConfirm: { en: "Are you sure you want to remove this item from the store inventory?", am: "ይህን ዕቃ ከግምጃ ቤት መሰረዝ ይፈልጋሉ?" },
  ordersSubmittedMsg: { en: "Orders Submitted Successfully!", am: "ትዕዛዞቹ ተልከዋል!" },
  transferSavedMsg: { en: "Transfer Record Saved (Merged if duplicate).", am: "ዝውውሩ ተመዝግቧል (ተመሳሳይ ካለ ተደምሯል)።" },
  programSavedMsg: { en: "Program Saved & Archived", am: "ፕሮግራሙ ተቀምጧል" },
  recipeSavedMsg: { en: "Daily Recipe Saved Successfully.", am: "የዕለቱ የምግብ አዘገጃጀት ተቀምጧል።" },
  analysisFailed: { en: "Analysis failed. Check connection.", am: "ትንታኔው አልተሳካም። ኮኔክሽን ያረጋግጡ።" },
  manpowerError: { en: "Error: Manpower count must be greater than 0", am: "ስህተት፡ የሰው ኃይል ቁጥር ከ 0 መብለጥ አለበት።" },
  aiMenuApplied: { en: "AI Menu Applied to Table. Please Review & Save.", am: "AI ሜኑ ገብቷል። እባክዎ ያረጋግጡና ያስቀምጡ።" },
  addedToCart: { en: "Added {item} to Order Cart", am: "{item} ወደ ትዕዛዝ ዘንቢል ገብቷል።" },
  noRecentItems: { en: "No items recorded in the last 3 active days.", am: "ባለፉት 3 ቀናት የተመዘገበ የለም።" },
  noPendingOrders: { en: "No pending orders found.", am: "ምንም ያልተጠናቀቀ ትዕዛዝ የለም።" },
  completed: { en: "Completed", am: "ተጠናቀቀ" },
  transferInfo: { en: "Transfer Info", am: "የዝውውር መረጃ" },
  transferFromLabel: { en: "From", am: "ከ" },
  transferToLabel: { en: "To", am: "ወደ" },
  requiredWk: { en: "Required (Wk)", am: "ፍላጎት (ሳምንት)" },
  estDaysLeft: { en: "Est. Days Left", am: "የቀረው ቀን" },
  printMode: { en: "Print Mode", am: "ፕሪንት" },
  recipe: { en: "Recipe", am: "አዘገጃጀት" },
  issue: { en: "Issue", am: "አውጣ" },
  generated: { en: "Generated", am: "የተዘጋጀው" },
  action: { en: "Action", am: "ተግባር" },
  breakfast: { en: "Breakfast", am: "ቁርስ" },
  lunch: { en: "Lunch", am: "ምሳ" },
  dinner: { en: "Dinner", am: "እራት" },

  // --- RANKS & COMMANDS ---
  "Air Force": { en: "Air Force", am: "አየር ኃይል" },
  "Ground Force": { en: "Ground Force", am: "ምድር ኃይል" },
  "Navy": { en: "Navy", am: "ባህር ኃይል" },
  "Special Force": { en: "Special Force", am: "ልዩ ኃይል" },
  "Commando": { en: "Commando", am: "ኮማንዶ" },
  "Civil": { en: "Civil", am: "ሲቪል" },
  "Others": { en: "Others", am: "ሌሎች" },

  // --- RANK GROUP HEADERS ---
  "Air Force Rank": { en: "Air Force Rank", am: "የአየር ኃይል ማዕረግ" },
  "Ground Force Rank": { en: "Ground Force Rank", am: "የምድር ኃይል ማዕረግ" },
  "Non-Commissioned Rank": { en: "Non-Commissioned Rank", am: "የባለ ሌላ ማዕረግ" },
  "Navy Rank": { en: "Navy Rank", am: "የባህር ኃይል ማዕረግ" },
  "Civil Rank": { en: "Civil Rank", am: "የሲቪል ማዕረግ" },

  // --- AIR FORCE RANKS ---
  "ጁ/ኤክ": { en: "Jr. Tech", am: "ጁ/ኤክ" },
  "ሲ/ኤክ": { en: "Sr. Tech", am: "ሲ/ኤክ" },
  "ሊ/ኤክ": { en: "Lead Tech", am: "ሊ/ኤክ" },
  "ጁ/ቴክ": { en: "Jr. Technician", am: "ጁ/ቴክ" },
  "ሲ/ቴክ": { en: "Sr. Technician", am: "ሲ/ቴክ" },
  "ሊ/ቴክ": { en: "Lead Technician", am: "ሊ/ቴክ" },
  "ማ/ቴክ": { en: "Master Technician", am: "ማ/ቴክ" },
  "ጁ/ዋ/ኦ": { en: "Jr. Warrant Officer", am: "ጁ/ዋ/ኦ" },
  "ሲ/ዋ/ኦ": { en: "Sr. Warrant Officer", am: "ሲ/ዋ/ኦ" },
  "ቺ/ዋ/ኦ": { en: "Chief Warrant Officer", am: "ቺ/ዋ/ኦ" },

  // --- GROUND FORCE RANKS ---
  "ምልምል": { en: "Recruit", am: "ምልምል" },
  "መሰ/ወ/ር": { en: "Basic Soldier", am: "መሰ/ወ/ር" },
  "ም/፲/አለቃ": { en: "Lance Corporal", am: "ም/፲/አለቃ" },
  "፲/አለቃ": { en: "Corporal", am: "፲/አለቃ" },
  "፶/አለቃ": { en: "Sergeant", am: "፶/አለቃ" },
  "ም/መ/አለቃ": { en: "Staff Sergeant", am: "ም/መ/አለቃ" },
  "መቶ አለቃ": { en: "Lieutenant", am: "መቶ አለቃ" },
  "ሻ/ል": { en: "Captain", am: "ሻ/ል" },
  "ሻ/ቃ": { en: "Major", am: "ሻ/ቃ" },
  "ሌ/ኮ": { en: "Lieutenant Colonel", am: "ሌ/ኮ" },
  "ኮሎነል": { en: "Colonel", am: "ኮሎነል" },

  // --- NON-COMMISSIONED RANKS ---
  "መ/፶/አለቃ": { en: "Master Sergeant", am: "መ/፶/አለቃ" },
  "ሻምል ባሻ": { en: "Sergeant Major", am: "ሻምል ባሻ" },
  "ሻለቃ መ/ባሻ": { en: "Battalion Sgt Major", am: "ሻለቃ መ/ባሻ" },
  "ሻለቃ ባሻ": { en: "Command Sgt Major", am: "ሻለቃ ባሻ" },

  // --- NAVY RANKS ---
  "ምል/መርከበኛ": { en: "Seaman Recruit", am: "ምል/መርከበኛ" },
  "መርከበኛ": { en: "Seaman", am: "መርከበኛ" },
  "መሪ መርከበኛ": { en: "Leading Seaman", am: "መሪ መርከበኛ" },
  "ፒቲ ኦፊሰር": { en: "Petty Officer", am: "ፒቲ ኦፊሰር" },
  "ቺፍ ፒቲ ኦፊሰር": { en: "Chief Petty Officer", am: "ቺፍ ፒቲ ኦፊሰር" },

  // --- CIVIL RANKS ---
  "ወጣት": { en: "Youth / Mr.", am: "ወጣት" },
  "ወ/ሪት": { en: "Miss", am: "ወ/ሪት" },
  "ወ/ሮ": { en: "Mrs.", am: "ወ/ሮ" },
  "አቶ": { en: "Mr.", am: "አቶ" },
  "ዶ/ር": { en: "Dr.", am: "ዶ/ር" },
  "ፕሮፌሰር": { en: "Professor", am: "ፕሮፌሰር" },
  "እን/ር": { en: "Engineer", am: "እን/ር" },
  "ጠበቃ": { en: "Attorney", am: "ጠበቃ" },
  "መምህር/ሪት": { en: "Teacher", am: "መምህር/ሪት" },
  "ሌሎች": { en: "Others", am: "ሌሎች" },
  "Enlisted": { en: "Enlisted", am: "የበታች ሹም" },
  "Recruit": { en: "Recruit", am: "ምልምል" },
  "Private": { en: "Private", am: "መሰረታዊ ወታደር" },
  "Lance CPL": { en: "Lance CPL", am: "ም/አስር አለቃ" },
  "Corporal": { en: "Corporal", am: "አስር አለቃ" },
  "Sergeant": { en: "Sergeant", am: "ሃምሳ አለቃ" },
  "NCOs": { en: "NCOs", am: "ባለ ሌላ ማዕረግተኛ" },
  "Officers": { en: "Officers", am: "መኮንኖች" },
  "Second Lieutenant": { en: "Second Lieutenant", am: "ም/መቶ አለቃ" },
  "Lieutenant": { en: "Lieutenant", am: "መቶ አለቃ" },
  "Captain": { en: "Captain", am: "ሻምበል" },
  "Major": { en: "Major", am: "ሻለቃ" },
  "Lieutenant Colonel": { en: "Lieutenant Colonel", am: "ሌተናል ኮሎኔል" },
  "Colonel": { en: "Colonel", am: "ኮሎኔል" },
  "Seaman Recruit": { en: "Seaman Recruit", am: "ምልምል መርከበኛ" },
  "Seaman": { en: "Seaman", am: "መርከበኛ" },
  "Leading Seaman": { en: "Leading Seaman", am: "መሪ መርከበኛ" },
  "Petty Officers": { en: "Petty Officers", am: "ፔቲ ኦፊሰሮች" },

  // --- MANPOWER TYPES ---
  "Payroll": { en: "Payroll", am: "ፔይሮል" },
  "Full Cash": { en: "Full Cash", am: "ሙሉ ከፋይ" },
  "Half Cash": { en: "Half Cash", am: "ተቆራራጭ ከፋይ" },
  "Transient": { en: "Transient", am: "ትራንዚንት" },
  "Pension": { en: "Pension", am: "ጡረታ" },

  // --- UNITS & DAYS ---
  Kg: { en: "Kg", am: "ኪ.ግ" },
  Gram: { en: "Gram", am: "ግራም" },
  Litre: { en: "Litre", am: "ሊትር" },
  Quintal: { en: "Quintal", am: "ኩንታል" },
  Meter: { en: "Meter", am: "ሜትር" },
  Count: { en: "Count", am: "ፍሬ" },
  Pack: { en: "Pack", am: "ፓኬት" },
  Carton: { en: "Carton", am: "ካርቶን" },
  Tasa: { en: "Tasa", am: "ጣሳ" },
  Jerkan: { en: "Jerkan", am: "ጄሪካን" },
  Esir: { en: "Esir", am: "እሥር" },
  Dozen: { en: "Dozen", am: "ደርዘን" },
  Medeb: { en: "Medeb", am: "መደብ" },
  Kesha: { en: "Kesha", am: "ኬሻ" },
  Joniya: { en: "Joniya", am: "ጆኒያ" },
  Monday: { en: "Monday", am: "ሰኞ" },
  Tuesday: { en: "Tuesday", am: "ማክሰኞ" },
  Wednesday: { en: "Wednesday", am: "ረቡዕ" },
  Thursday: { en: "Thursday", am: "ሐሙስ" },
  Friday: { en: "Friday", am: "አርብ" },
  Saturday: { en: "Saturday", am: "ቅዳሜ" },
  Sunday: { en: "Sunday", am: "እሁድ" },

  // --- AUDIT PAGE ---
  auditCenter: { en: "Audit Center", am: "የኦዲት ማዕከል" },
  auditSubtitle: { en: "Generate automated reports, manual docs, and manage DB.", am: "የኦዲት ሪፖርቶችን ያዘጋጁ እና ዳታቤዝ ያስተዳድሩ።" },
  selectSection: { en: "Select Section", am: "ክፍል ይምረጡ" },
  automatedAudit: { en: "Automated Audit", am: "አውቶማቲክ ኦዲት" },
  manualAudit: { en: "Manual Audit", am: "ማኑዋል ኦዲት" },
  marketHistory: { en: "Market History", am: "የገበያ ታሪክ" },
  otherDailyCosts: { en: "Other Daily Expenses (Labour & Transport)", am: "ሌሎች ዕለታዊ ወጪዎች (የጉልበት እና የትራንስፖርት)" },
  dayGrandTotal: { en: "Day Grand Total", am: "የዕለቱ አጠቃላይ ድምር" },
  noMarketHistoryData: { en: "No expense records found for the selected month.", am: "ለተመረጠው ወር ምንም የወጪ መረጃ አልተገኘም።" },
  selectDate: { en: "Select Date", am: "ቀን ይምረጡ" },
  calculators: { en: "Calculators", am: "ካልኩሌተሮች" },
  dbAdmin: { en: "DB Admin", am: "ዳታቤዝ አስተዳደር" },
  reportConfig: { en: "Report Configuration", am: "የሪፖርት ማስተካከያ" },
  fiscalYear: { en: "Fiscal Year", am: "በጀት ዓመት" },
  recipientLabel: { en: "Recipient", am: "ለማን" },
  recipientPlaceholder: { en: "e.g. Commander", am: "ለምሳሌ፡ አዛዥ" },
  city: { en: "City", am: "ከተማ" },
  subjectPrefix: { en: "Subject Prefix", am: "ጉዳዩ" },
  subjectPlaceholder: { en: "Subject...", am: "ጉዳዩ..." },
  pageCount: { en: "Page Count", am: "የገጽ ብዛት" },
  pageCountPlaceholder: { en: "e.g. 3", am: "ለምሳሌ 3" },
  chairmanName: { en: "Chairman Name", am: "የሰብሳቢ ስም" },
  chairmanTitle: { en: "Chairman Title", am: "የሰብሳቢ ማዕረግ/ኃላፊነት" },
  chairmanTitlePlaceholder: { en: "Title...", am: "ኃላፊነት..." },
  auditorName: { en: "Auditor Name", am: "የኦዲተር ስም" },
  printReport: { en: "Print Report", am: "ሪፖርት ፕሪንት" },
  downloadPdf: { en: "Download PDF", am: "ፒዲኤፍ አውርድ" },
  downloadDocx: { en: "Download DOCX", am: "DOCX አውርድ" },
  printPreview: { en: "Print Preview", am: "ቅድመ እይታ" },
  closePreview: { en: "Close Preview", am: "ቅድመ እይታ ዝጋ" },
  printNow: { en: "Print Now", am: "ፕሪንት አድርግ" },
  clickPreview: { en: "Click to Preview / Print", am: "ለማየት / ፕሪንት ለማድረግ ይጫኑ" },
  generatedOn: { en: "Generated on", am: "የተዘጋጀው በ" },
  overpaidAmount: { en: "Overpaid Amount", am: "ተጨማሪ ክፍያ" },
  
  // --- AUDIT REPORT BODY STRINGS (MODIFIED FOR TARGETED REPLACEMENT) ---
  auditReportFor: { en: "Audit Report for", am: "የ" },
  auditSubjectSuffix: { en: "Logistics Audit", am: "ወር የግብር ቤት ኦዲት ሪፖርት ስለማቅረብ ይመለከታል" },
  auditBodyIntro: { en: "This audit report covers the month of", am: "በጉዳዩ ለመግለጽ እንደተሞከረው የ" },
  auditBodyMid: { en: "in the year", am: "ወር" },
  auditBodyEnd: { en: "listing all incomes and expenditures. Total pages:", am: "ዓ/ም የግብር ቤት ኦዲት" },
  auditBodyPages: { en: "pages.", am: "ገፅ አባሪ አድርገን የላክን መሆኑን በአክብሮት እንገልጻለን።" },
  
  withRegards: { en: "With Regards", am: "ከሰላምታ ጋር" },
  auditor: { en: "Auditor", am: "ኦዲተር" },
  incomeExpenseSummary: { en: "Income & Expense Summary", am: "የገቢ እና ወጪ ማጠቃለያ" },
  incomeTitle: { en: "INCOME", am: "ገቢ" },
  payrollCount: { en: "Payroll Count", am: "የፔይሮል ብዛት" },
  groundForce: { en: "Ground Force", am: "ምድር ኃይል" },
  fullCash: { en: "Full Cash", am: "ሙሉ ከፋይ" },
  halfCash: { en: "Half Cash", am: "ተቆራራጭ ከፋይ" },
  people: { en: "people", am: "ሰው" },
  transient: { en: "Transient", am: "ትራንዚንት" },
  miscIncome: { en: "Misc. Sales/Income", am: "የተለያዩ ሽያጭ/ገቢ" },
  transferFromPrev: { en: "Transfer (Prev Month)", am: "የወር ዝውውር" },
  totalIncome: { en: "TOTAL INCOME", am: "ጠቅላላ ገቢ" },
  expenditureTitle: { en: "EXPENDITURE", am: "ወጪ" },
  refund: { en: "Refund", am: "ብር ተመላሽ" },
  otherCosts: { en: "Other Costs", am: "ሌሎች ወጪዎች" },
  totalExpense: { en: "TOTAL EXPENSE", am: "ጠቅላላ ወጪ" },
  netBalance: { en: "NET BALANCE", am: "ከወጪ ቀሪ" },
  netPlusTransfersSummary: { en: "Net Balance + Total price of items transferred to next month", am: "ከወጪ ቀሪ + ወደሚቀጥለው ወር በንብረት የተሸጋገረ ጠቅላላ ዋጋ" },
  summaryNetBalanceCash: { en: "1. Net Cash Balance", am: "1. ከወጪ ቀሪ (በጥሬ ገንዘብ)" },
  summaryTransferredItems: { en: "2. Transferred Items Total (In-Kind)", am: "2. በንብረት የተሸጋገረ ጠቅላላ ዋጋ" },
  summaryTotalTransferredNextMonth: { en: "3. Total Value Transferred to Next Month", am: "3. ወደሚቀጥለው ወር የተሸጋገረ ጠቅላላ ሀብት/መጠን" },
  marketListTitle: { en: "Market Expense Details", am: "የገበያ ወጪ ዝርዝር" },
  sno: { en: "S.No", am: "ተ.ቁ" },
  itemType: { en: "Item Type", am: "የዕቃ ዓይነት" },
  measurement: { en: "Unit", am: "መለኪያ" },
  totalPrice: { en: "Total Price", am: "ጠቅላላ ዋጋ" },
  noMarketData: { en: "No market data found for this month.", am: "ለዚህ ወር የገበያ መረጃ የለም።" },
  transferNextTitle: { en: "Items Transfer to Next Month", am: "ወደሚቀጥለው ወር በንብረት የዞረ" },
  estimation: { en: "Estimation", am: "ግምታዊ ዋጋ" },
  noTransferData: { en: "No transfers found.", am: "ምንም ዝውውር የለም።" },
  manpowerRosterTitle: { en: "Manpower Roster", am: "የሰው ኃይል ዝርዝር" },
  name: { en: "Name", am: "ስም" },
  payment: { en: "Payment", am: "ክፍያ" },
  noManpowerData: { en: "No manpower records found.", am: "የሰው ኃይል መረጃ የለም።" },
  
  // --- MANUAL AUDIT & CALC ---
  manualReport: { en: "Manual Audit Report", am: "ማኑዋል ኦዲት ሪፖርት" },
  saveDoc: { en: "Save as DOC", am: "DOC አስቀምጥ" },
  startTyping: { en: "Start typing your report here...", am: "ሪፖርትዎን እዚህ መጻፍ ይጀምሩ..." },
  marketCalc: { en: "Market Calculator", am: "የገበያ ካልኩሌተር" },
  openStdCalc: { en: "Open Std. Calculator", am: "ካልኩሌተር ክፈት" },
  resetForm: { en: "Reset Form", am: "ቅጽ አጽዳ" },
  itemQty: { en: "Item Qty", am: "ብዛት" },
  cost: { en: "Cost", am: "ዋጋ" },
  total: { en: "Total", am: "ጠቅላላ" },
  addNewRow: { en: "Add New Row", am: "አዲስ ተራ ቁጥር" },
  totalQty: { en: "Total Qty", am: "ጠቅላላ ብዛት" },
  avgSinglePrice: { en: "Avg Single Price", am: "አማካይ የአንዱ ዋጋ" },
  tacticalCalc: { en: "Tactical Calculator", am: "ታክቲካል ካልኩሌተር" },
  
  // --- DB ADMIN ---
  dbAdministration: { en: "Database Administration", am: "ዳታቤዝ አስተዳደር" },
  systemBackup: { en: "System Backup", am: "ሲስተም ባካፕ" },
  safeZone: { en: "Safe Zone", am: "አስተማማኝ" },
  backupDesc: { en: "Download a full copy of the entire system database (JSON). Keep this safe.", am: "የሲስተሙን ሙሉ ዳታ (JSON) ያውርዱ። ይህን ፋይል በጥንቃቄ ያስቀምጡ።" },
  downloadBackup: { en: "Download Full Backup", am: "ሙሉ ባካፕ አውርድ" },
  restoreData: { en: "Restore Data", am: "ዳታ መልስ" },
  overwriteMode: { en: "Overwrite Mode", am: "ሙሉ በሙሉ ይቀይራል" },
  restoreDesc: { en: "Upload a backup file to restore the system. WARNING: This replaces current data.", am: "ባካፕ ፋይል በመጫን ሲስተሙን ይመልሱ። ማስጠንቀቂያ፦ ያለዎትን መረጃ በሙሉ ይቀይረዋል።" },
  selectBackup: { en: "Select Backup File", am: "ባካፕ ፋይል ይምረጡ" },
  confirmRestore: { en: "Confirm System Restore", am: "ሲስተም መመለስን ያረጋግጡ" },
  restoreWarning1: { en: "Are you sure you want to restore from:", am: "እርግጠኛ ነዎት? ከዚህ ፋይል ነው የሚመለሰው፦" },
  restoreWarning2: { en: "WARNING: This will overwrite ALL current data.", am: "ማስጠንቀቂያ፦ ይህ ያለዎትን መረጃ በሙሉ ያጠፋል።" },
  readingBackup: { en: "Reading backup file...", am: "ፋይሉን በማንበብ ላይ..." },
  readFailed: { en: "Failed to read file.", am: "ፋይሉን ማንበብ አልተቻለም።" },
  saveError: { en: "Error saving to database.", am: "ወደ ዳታቤዝ ማስገባት አልተቻለም።" },
  restoreSuccess: { en: "System Restored Successfully! Reloading...", am: "ሲስተሙ በትክክል ተመልሷል! በመጫን ላይ..." },
  invalidBackup: { en: "Invalid Backup File Structure.", am: "የባካፕ ፋይሉ ትክክል አይደለም።" },
  factoryReset: { en: "Factory Reset", am: "ፋክተሪ ሪሴት" },
  dangerZone: { en: "Danger Zone", am: "አደገኛ ቀጠና" },
  wipeDesc: { en: "Select specific data sections to wipe, or perform a full system reset. Irreversible.", am: "የሚፈልጉትን የዳታ ክፍል ወይም ሙሉ ሲስተሙን ለማጥፋት ይምረጡ። ይህን መመለስ አይቻልም።" },
  configureDel: { en: "Configure Deletion", am: "ማጥፊያ አስተካክል" },
  selectDel: { en: "Select Data to Delete", am: "የሚጠፋውን ይምረጡ" },
  unselectAll: { en: "Unselect All", am: "ሁሉንም ተው" },
  selectAll: { en: "Select All", am: "ሁሉንም ምረጥ" },
  confirmDel: { en: "Confirm Deletion", am: "ማጥፋትን አረጋግጥ" },
  noSelection: { en: "No Selection", am: "የተመረጠ የለም" },
  noDataSelected: { en: "Please select at least one data type to delete.", am: "እባክዎ የሚጠፋ ቢያንስ አንድ ዓይነት ይምረጡ።" },
  confirmDeletion: { en: "Confirm Deletion", am: "ማጥፋትን አረጋግጥ" },
  deleteWarning: { en: "You are about to delete X data categories. Are you sure?", am: "X የዳታ ዓይነቶችን ሊያጠፉ ነው። እርግጠኛ ነዎት?" },
  finalWarning: { en: "FINAL WARNING", am: "የመጨረሻ ማስጠንቀቂያ" },
  irreversibleWarning: { en: "This action is IRREVERSIBLE. The selected data will be lost forever.", am: "ይህ እርምጃ አይመለስም። የተመረጠው መረጃ ለዘላለም ይጠፋል።" },
  backupSuccess: { en: "Backup generated successfully.", am: "ባካፕ በትክክል ተዘጋጅቷል።" },
  db_manpower: { en: "Manpower", am: "የሰው ኃይል" },
  db_incomeItems: { en: "Income Items", am: "የገቢ ዕቃዎች" },
  db_subsidies: { en: "Subsidies", am: "ድጎማዎች" },
  db_transfers: { en: "Transfers", am: "ዝውውሮች" },
  db_expenses: { en: "Expenses", am: "ወጪዎች" },
  db_refunds: { en: "Refunds", am: "ተመላሾች" },
  db_storeItems: { en: "Store Items", am: "የግምጃ ቤት ዕቃዎች" },
  db_storeOrders: { en: "Store Orders", am: "የትዕዛዝ መዝገብ" },
  db_foodProgramArchive: { en: "Food Prog. Archives", am: "የምግብ ፕሮግራም አርካይቭ" },
  db_notes: { en: "Notes", am: "ማስታወሻዎች" },
  db_mealPlanner: { en: "Meal Planner", am: "የምግብ እቅድ ማስያ" },
  db_committeeMembers: { en: "Committee Members", am: "የኮሚቴ አባላት" },

  // --- DATA EDITOR ---
  loadingDatabase: { en: "Loading Database...", am: "ዳታቤዝ በመጫን ላይ..." },
  cat_HR: { en: "HR", am: "የሰው ኃይል" },
  cat_Finance: { en: "Finance", am: "ፋይናንስ" },
  cat_Logistics: { en: "Logistics", am: "ሎጅስቲክስ" },
  cat_System: { en: "System", am: "ሲስተም" },
  recordUpdated: { en: "Record updated successfully.", am: "መዝገቡ በትክክል ተስተካክሏል።" },
  confirmDeleteTitle: { en: "Confirm Deletion", am: "ማጥፋትን አረጋግጥ" },
  confirmDeleteRecord: { en: "Are you sure you want to permanently delete this record? This action cannot be undone.", am: "ይህን መዝገብ ሙሉ በሙሉ ለማጥፋት እርግጠኛ ነዎት? ይህን መመለስ አይቻልም።" },
  recordDeleted: { en: "Record deleted successfully.", am: "መዝገቡ በትክክል ተሰርዟል።" },
  jsonError: { en: "JSON Error", am: "የ JSON ስህተት" },
  invalidJson: { en: "Invalid JSON format. Please fix syntax errors before saving.", am: "የ JSON አጻጻፍ ትክክል አይደለም። እባክዎ ከማስቀመጥዎ በፊት ስህተቱን ያስተካክሉ።" },
  collections: { en: "Collections", am: "ስብስቦች" },
  searchRecords: { en: "Search records...", am: "መዝገቦችን ይፈልጉ..." },
  noRecordsFound: { en: "No records found", am: "ምንም መዝገብ አልተገኘም" },
  changeQueryHint: { en: "Try changing the search query or select a different collection.", am: "የፍለጋ ቃሉን ይቀይሩ ወይም ሌላ ስብስብ ይምረጡ።" },
  editRecord: { en: "Edit Record", am: "መዝገብ አስተካክል" },
  dbEditCaution: { en: "Caution: Direct database editing. Ensure data integrity.", am: "ማስጠንቀቂያ፦ ቀጥታ የዳታቤዝ እርማት። የመረጃውን ትክክለኛነት ያረጋግጡ።" },
  complexData: { en: "Complex Data Object / Array", am: "ውስብስብ የዳታ ስብስብ (Array/Object)" },
  editJson: { en: "Edit JSON", am: "JSON አስተካክል" },
  applyJsonChanges: { en: "Apply JSON Changes", am: "የ JSON ለውጦችን ተግብር" },
  jsonEditor: { en: "JSON Editor", am: "JSON ማስተካከያ" },

  // --- OTHERS ---
  otherMeasurement: { en: "Other", am: "ሌላ መለኪያ" },

  // --- SEARCH PAGE ---
  marketTrends: { en: "Market Trends", am: "የገበያ ሁኔታ" },
  filters: { en: "Filters", am: "ማጣሪያዎች" },
  showDuplicatesOnly: { en: "Show Duplicates Only", am: "ተመሳሳይ መረጃዎችን ብቻ አሳይ" },
  aiIntelligenceReport: { en: "AI Intelligence Report", am: "የ AI ትንታኔ ሪፖርት" },
  processingNeuralAnalysis: { en: "Processing Neural Analysis...", am: "ትንታኔው እየተሰራ ነው..." },
  found: { en: "Found", am: "የተገኘው" },
  potentialDuplicates: { en: "Potential Duplicates", am: "ተመሳሳይ ሊሆኑ የሚችሉ" },
  page: { en: "Page", am: "ገጽ" },
  of: { en: "of", am: "ከ" },
  prev: { en: "Prev", am: "ቀዳሚ" },
  next: { en: "Next", am: "ቀጣይ" },
  noRecordsMatch: { en: "No records found in the database.", am: "በዳታቤዝ ውስጥ ምንም መረጃ አልተገኘም።" },
  adjustQueryHint: { en: "Try adjusting your query or disabling duplicate filters.", am: "እባክዎ ቃላቶቹን ይቀይሩ ወይም ማጣሪያውን ያጥፉ።" },
  trendAnalysisSelector: { en: "Trend Analysis Selector", am: "የትንታኔ መምረጫ" },
  chooseItemAnalyze: { en: "-- Choose Item to Analyze --", am: "-- ለመተንተን ዕቃ ይምረጡ --" },
  volatilityOverTime: { en: "Single Price Volatility Over Time", am: "የአንዱ ዋጋ መዋዠቅ በጊዜ ሂደት" },
  currentPrice: { en: "Current Price", am: "የአሁን ዋጋ" },
  firstRecorded: { en: "First Recorded", am: "መጀመሪያ የተመዘገበው" },
  lastRecorded: { en: "Last Recorded", am: "መጨረሻ የተመዘገበው" },
  noPriceHistory: { en: "No price history data found for this item.", am: "ለዚህ ዕቃ የዋጋ ታሪክ የለም።" },
  selectItemVisualize: { en: "Select an item from the dropdown to visualize market price changes.", am: "የገበያ ዋጋ ለውጥን ለማየት ከዝርዝሩ ዕቃ ይምረጡ።" },
  costFluctuationHint: { en: "See how costs fluctuate over days and months.", am: "ዋጋዎች በቀናት እና በወራት እንዴት እንደተቀያየሩ ይመልከቱ።" },
  searchPlaceholder: { en: "Search database records or ask AI...", am: "ከዳታቤዝ ይፈልጉ ወይም AI ይጠይቁ..." },
  
  // --- CHATBOT ---
  aiAssistant: { en: "AI Assistant", am: "AI ረዳት" },
  onlineReady: { en: "ONLINE • READY FOR ANALYSIS", am: "ኦንላይን • ለትንታኔ ዝግጁ" },
  typeQuestion: { en: "Type your question...", am: "ጥያቄዎን ይጻፉ..." },
  resetChat: { en: "Reset Chat", am: "ቻቱን አጥፋ" },
  howCanIHelp: { en: "How can I help you today?", am: "ዛሬ ምን ልርዳዎት?" },
  askAbout: { en: "Ask about expenses, trends, or predict future costs.", am: "ስለ ወጪ፣ የገበያ ሁኔታ ይጠይቁ ወይም የወደፊት ወጪዎችን ይተንብዩ።" },

  // --- NOTEBOOK PAGE ---
  fieldNotebook: { en: "Field Notebook", am: "የመስክ ማስታወሻ" },
  notebookSubtitle: { en: "Log incidents, plans, and general notes.", am: "ክስተቶችን፣ ዕቅዶችን እና ማስታወሻዎችን ይመዝግቡ።" },
  newEntry: { en: "New Entry", am: "አዲስ መዝገብ" },
  category: { en: "Category", am: "ምድብ" },
  subject: { en: "Subject", am: "ርዕስ" },
  enterTitle: { en: "Enter title...", am: "ርዕስ ያስገቡ..." },
  details: { en: "Details", am: "ዝርዝር" },
  writeDetails: { en: "Write details here...", am: "ዝርዝሩን እዚህ ይጻፉ..." },
  saveEntry: { en: "Save Entry", am: "መዝገቡን አስቀምጥ" },
  noNotes: { en: "No notes recorded yet.", am: "ምንም ማስታወሻ አልተመዘገበም።" },
  addFirstEntryHint: { en: "Use the form on the left to add your first entry.", am: "የመጀመሪያውን ለመመዝገብ በግራ በኩል ያለውን ቅጽ ይጠቀሙ።" },
  deleteNote: { en: "Delete Note", am: "ማስታወሻ አጥፋ" },
  deleteNoteConfirm: { en: "Are you sure you want to delete this note?", am: "ይህን ማስታወሻ ለማጥፋት እርግጠኛ ነዎት?" },
  generalNote: { en: "General Note", am: "ጠቅላላ ማስታወሻ" },
  incidentReport: { en: "Incident Report", am: "የክስተት ሪፖርት" },
  futurePlan: { en: "Future Plan", am: "የወደፊት ዕቅድ" },
  General: { en: "General Note", am: "ጠቅላላ ማስታወሻ" },
  Incident: { en: "Incident Report", am: "የክስተት ሪፖርት" },
  Plan: { en: "Future Plan", am: "የወደፊት ዕቅድ" },

  // --- QUERY TEMPLATES ---
  q_duplicates: { en: "Find potential duplicate entries in expenses", am: "በወጪዎች ላይ ተመሳሳይ ሊሆኑ የሚችሉትን ፈልግ" },
  q_expenses5000: { en: "Show all expenses over 5000 Birr", am: "ከ 5000 ብር በላይ ወጪዎችን አሳይ" },
  q_incomeVsExpense: { en: "Compare total income vs total expenses", am: "ጠቅላላ ገቢ እና ወጪን አወዳድር" },
  q_refunds: { en: "Summarize all refund reasons and amounts", am: "የተመላሽ ምክንያቶችን እና መጠኖችን አጠቃልል" },
  q_marketEfficiency: { en: "Analyze market purchase cost efficiency", am: "የገበያ ግዢ ዋጋ ቆጣቢነትን ተንትን" },
  q_topExpenditures: { en: "List top 5 highest expenditures", am: "ከፍተኛ 5 ወጪዎችን ዘርዝር" },
  
  // --- RESULT CATEGORIES ---
  subsidy: { en: "Subsidy", am: "ድጎማ" },
  transfer: { en: "Transfer", am: "ዝውውር" },

  // --- ABOUT PAGE ---
  name_andualem: { en: "Andualem Koriya", am: "አንዱዓለም ኮሪያ" },
  developer_bio: { en: "Developer Bio", am: "ስለ አዘጋጁ" },
  aboutSystemTitle: { en: "What this system does", am: "ይህ ሲስተም ምን ይሠራል?" },
  
  bio_p1: { 
    en: "I am a soldier, a Cybersecurity degree student and an AI Prompt Engineer. I always use AI to solve the problems around me.", 
    am: "እኔ ወታደር፣ የሳይበር ደህንነት ዲግሪ ተማሪ እና የ AI ፕሮምፕት መሐንዲስ ነኝ። ሁልጊዜም AIን በመጠቀም በአቅራቢያዬ የሚገኙ ችግሮችን እፈታለሁ።" 
  },
  bio_p2: { 
    en: "I built this system to solve the problems I met during working hours.", 
    am: "ይህን ሲስተም እንድሠራ ያደረገኝ በሥራ ሰዓት የሚያጋጥሙ ችግሮችን ለመቅረፍ ስል ነው።" 
  },

  aboutSys_1: { en: "Records manpower, sales, subsidy and transfer income", am: "የሰው ኃይል፣ የሽያጭ፣ የድጎማ እና የዝውውር ገቢ ይመዘግባል" },
  aboutSys_2: { en: "Records expenses and refunds", am: "ወጪዎችን እና ተመላሾችን ይመዘግባል" },
  aboutSys_3: { en: "Manages store stock and orders", am: "የዕቃ ቤት ክምችትን እና ትዕዛዞችን ያስተዳድራል" },
  aboutSys_4: { en: "Plans the food program", am: "የምግብ ፕሮግራም ያቅዳል" },
  aboutSys_5: { en: "Audits automatically from the entered data, without anyone's help", am: "በገባው መረጃ ብቻ ያለማንም እገዛ በራሱ ኦዲት ያደርጋል" },
  aboutSys_6: { en: "Produces a printable audit report", am: "ለህትመት የተዘጋጀ የኦዲት ሪፖርት ያወጣል" },
  aboutSys_7: { en: "Tracks market price changes", am: "የገበያ ዋጋ ለውጥን ይከታተላል" },
  aboutSys_8: { en: "Backs up data and shares a view-only copy by QR", am: "መረጃን ባክአፕ ያደርጋል፤ ለተመልካቾች በ QR ያጋራል" },
  aboutOtherWorks: { en: "View my other works", am: "ሌሎች ሥራዎቼን ለማየት ይንኩ" },

  // --- FIX: RECENT ACTIVITY TYPE BADGES (Home.tsx uses item.type.toLowerCase()) ---
  storeitem: { en: "Store Item", am: "የግምጃ ቤት ዕቃ" },
  storeorder: { en: "Store Order", am: "የግምጃ ቤት ትዕዛዝ" },
  note: { en: "Note", am: "ማስታወሻ" },
  notAvailable: { en: "N/A", am: "አይገኝም" },

  // --- LAYOUT: SYSTEM RESTORE DIALOG (was hardcoded English only) ---
  systemRestoreTitle: { en: "System Restore", am: "ሲስተም እንደገና ማስጀመር" },
  confirmRestoreSystemMsg: { en: "Are you sure you want to restore the system from backup?", am: "ከባካፕ ሲስተሙን መልሰው ማስጀመር ይፈልጋሉ?" },
  restoreFailedTitle: { en: "Restore Failed", am: "መመለስ አልተሳካም" },
  restoreFailedMsg: { en: "The file format is incorrect. It looks like a section export (Array), not a Full System Backup (Object). Use the specific page import tool instead.", am: "የፋይሉ አጻጻፍ ትክክል አይደለም። ይህ የአንድ ክፍል ውጤት (Array) እንጂ ሙሉ ሲስተም ባካፕ (Object) አይመስልም። እባክዎ የተለየውን የገጽ ማስመጫ መሳሪያ ይጠቀሙ።" },
  invalidBackupTitle: { en: "Invalid Backup", am: "ልክ ያልሆነ ባካፕ" },
  invalidBackupMsg: { en: "This file does not appear to be a valid ARMS database backup.", am: "ይህ ፋይል ትክክለኛ የARMS ዳታቤዝ ባካፕ አይመስልም።" },
  invalidFileTitle: { en: "Invalid File", am: "ልክ ያልሆነ ፋይል" },
  invalidFileMsg: { en: "The backup file structure is invalid.", am: "የባካፕ ፋይሉ አወቃቀር ልክ አይደለም።" },
  parsingErrorTitle: { en: "Parsing Error", am: "የንባብ ስህተት" },
  parsingErrorMsg: { en: "Failed to parse JSON file. It may be corrupted.", am: "JSON ፋይሉን ማንበብ አልተቻለም። ተበላሽቶ ሊሆን ይችላል።" },
  collapseSidebar: { en: "Collapse Sidebar", am: "የጎን ዝርዝርን ሰብስብ" },
  expandSidebar: { en: "Expand Sidebar", am: "የጎን ዝርዝርን ክፈት" },
  systemSecure: { en: "SYSTEM SECURE", am: "ሲስተሙ ደህንነቱ የተጠበቀ ነው" },

  // --- STORE: RATION HISTORY LOG ---
  rationHistoryTitle: { en: "Ration History (Monthly Log)", am: "የሬሽን ታሪክ (ወርሃዊ መዝገብ)" },
  noRationLogs: { en: "No ration logs found for this month.", am: "ለዚህ ወር ምንም የሬሽን መዝገብ የለም።" },

  // --- STORE: WEEKLY PROGRAM PAPER SETTINGS PLACEHOLDERS ---
  programTitlePlaceholder: { en: "Title", am: "ርዕስ" },
  programSubtitlePlaceholder: { en: "Subtitle", am: "ንዑስ ርዕስ" },
  footerLeftPlaceholder: { en: "Footer Left", am: "የግርጌ ግራ ጽሑፍ" },
  footerRightPlaceholder: { en: "Footer Right", am: "የግርጌ ቀኝ ጽሑፍ" },

  // --- STORE: EXAMPLE / HELPER PLACEHOLDERS ---
  egRiceOil: { en: "e.g. Rice, Oil", am: "ለምሳሌ፡ ሩዝ፣ ዘይት" },
  egMeat: { en: "e.g. Meat", am: "ለምሳሌ፡ ስጋ" },
  egUrgentHoliday: { en: "e.g. Urgent for holiday", am: "ለምሳሌ፡ ለበዓል አስቸኳይ" },
  noBuyer: { en: "No Buyer", am: "ገዢ የለም" },
  moreThan2Weeks: { en: "> 2 Weeks", am: "> 2 ሳምንት" },
  aiShortageFillerNote: { en: "AI Auto-Recommendation: Shortage Filler", am: "የ AI ራስ-ሰር ምክር፡ የጎደለውን መሙያ" },

  // --- INCOME: EXAMPLE / HELPER PLACEHOLDERS ---
  notesPlaceholder: { en: "Notes...", am: "ማስታወሻ..." },
  egRice: { en: "e.g. Rice", am: "ለምሳሌ፡ ሩዝ" },

  // --- ABOUT PAGE ---
  solutionArchitect: { en: "Solution Architect", am: "ሶሉሽን አርክቴክት" },
  aiEngineerRole: { en: "AI Prompt Engineer", am: "የ AI ፕሮምፕት መሐንዲስ" },
  tagCyberSecurity: { en: "CYBER SECURITY", am: "የሳይበር ደህንነት" },
  emailLabel: { en: "Email", am: "ኢሜይል" },
  callLabel: { en: "Call / Phone", am: "ስልክ / ጥሪ" },
  smsLabel: { en: "SMS / Message", am: "ኤስኤምኤስ / መልዕክት" },
  locationLabel: { en: "Location", am: "አድራሻ" },
  aboutLocationText: { en: "Ethiopian Air Force, Bishoftu", am: "የኢትዮጵያ አየር ኃይል, ቢሾፍቱ" },

  // --- NOTEBOOK PAGE ---
  filteredTag: { en: "(Filtered)", am: "(ተጣርቷል)" },

  // --- LOGIN PAGE ---
  syncingCloudData: { en: "SYNCING CLOUD DATA...", am: "ክላውድ ዳታ በማመሳሰል ላይ..." },
  githubPersonalToken: { en: "GitHub Personal Token", am: "የ GitHub የግል ቶከን" },
  ownerOrganization: { en: "Owner / Organization", am: "ባለቤት / ድርጅት" },
  repositoryName: { en: "Repository Name", am: "የሪፖዚቶሪ ስም" },
  databaseFilePath: { en: "Database File Path", am: "የዳታቤዝ ፋይል መንገድ" },
  selectBadge: { en: "select", am: "ምረጥ" },

  // --- SEARCH PAGE ---
  unknownLabel: { en: "Unknown", am: "የማይታወቅ" },
  fromDateLabel: { en: "From", am: "ከ" },
  toDateLabel: { en: "to", am: "እስከ" },

  // --- AUDIT: RICH TEXT EDITOR TOOLBAR ---
  editorUndo: { en: "Undo", am: "ወደ ኋላ መልስ" },
  editorRedo: { en: "Redo", am: "ወደ ፊት ድገም" },
  freezeBtn: { en: "Freeze", am: "አቆይ" },
  frozenBtn: { en: "Frozen", am: "የተቆለፈ" },
  freezeActiveTooltip: { en: "Manual edits are frozen (persisted on reload). Click to unfreeze.", am: "የማኑዋል ለውጦች ተቆልፈዋል (በሪሎድ ጊዜ አይጠፉም)። ለመክፈት ይጫኑ።" },
  freezeInactiveTooltip: { en: "Freeze manual edits to persist them across page reloads.", am: "የማኑዋል ለውጦች በሪሎድ ጊዜ እንዳይጠፉ ለማቆየት ይጫኑ።" },
  editorBold: { en: "Bold", am: "ደማቅ" },
  editorItalic: { en: "Italic", am: "ያዘነበለ" },
  editorUnderline: { en: "Underline", am: "ስር መስመር" },
  editorClearFormat: { en: "Clear Formatting", am: "ፎርማት አጽዳ" },
  editorDeleteSelection: { en: "Delete Selection", am: "የተመረጠውን ሰርዝ" },
  editorFontFamily: { en: "Font Family", am: "የፊደል ቅርፅ" },
  editorFontSize: { en: "Font Size", am: "የፊደል መጠን" },
  editorAlignLeft: { en: "Align Left", am: "ወደ ግራ አሰልፍ" },
  editorAlignCenter: { en: "Align Center", am: "መሃል ላይ አሰልፍ" },
  editorAlignRight: { en: "Align Right", am: "ወደ ቀኝ አሰልፍ" },
  editorNumberedList: { en: "Numbered List", am: "የቁጥር ዝርዝር" },
  editorBulletList: { en: "Bullet List", am: "የነጥብ ዝርዝር" },
  editorInsertTable: { en: "Insert Table", am: "ሰንጠረዥ አስገባ" },
  fontSansSerif: { en: "Sans-Serif", am: "Sans-Serif" },
  fontSerif: { en: "Serif", am: "Serif" },
  fontMonospace: { en: "Monospace", am: "Monospace" },
  sizeXSmall: { en: "X-Small", am: "እጅግ ትንሽ" },
  sizeSmall: { en: "Small", am: "ትንሽ" },
  sizeNormal: { en: "Normal", am: "መደበኛ" },
  sizeLarge: { en: "Large", am: "ትልቅ" },
  sizeXLarge: { en: "X-Large", am: "እጅግ ትልቅ" },
  sizeXXLarge: { en: "XX-Large", am: "በጣም ትልቅ" },
  sizeHuge: { en: "Huge", am: "ግዙፍ" },
  syncFromAutomatedTooltip: { en: "Sync / Reset to Automated Audit", am: "ከራስ-ሰር ኦዲት ጋር አመሳስል / ዳግም አስጀምር" },
  syncAutomatedBtn: { en: "Sync Automated", am: "ራስ-ሰር አመሳስል" },
  tableHeaderWord: { en: "Header", am: "ራስጌ" },
  tableCellWord: { en: "Cell", am: "ሕዋስ" },

  // --- AUDIT: CALCULATORS ---
  avgMarketCalcTitle: { en: "Average Market Calculator", am: "አማካይ የገበያ ካልኩሌተር" },
  standardCalcTitle: { en: "Standard Calc", am: "መደበኛ ካልኩሌተር" },

  // --- AUDIT: MANPOWER ROSTER ---
  activeLabel: { en: "Active", am: "አየተመገቡ ያሉ" },
  inactiveLabel: { en: "Inactive", am: "ያቋረጡ" },
  totalRoster: { en: "Total Roster", am: "ጠቅላላ የሰው ብዛት" },
  standardMonthlyRate: { en: "Standard Monthly Rate", am: "መደበኛ ወርሃዊ ተመን" },

  // --- AUDIT: DB ADMIN ---
  egUsername: { en: "e.g. username", am: "ለምሳሌ፡ የተጠቃሚ ስም" },
  egRepoName: { en: "e.g. repo-name", am: "ለምሳሌ፡ የሪፖ ስም" },
  egFolderFile: { en: "e.g. folder/file.json", am: "ለምሳሌ፡ folder/file.json" },
  verifyConnectTooltip: { en: "Verify credentials and connect to this path", am: "ማረጋገጫዎችን አረጋግጥ እና ከዚህ መንገድ ጋር ተገናኝ" },
  nowLabel: { en: "Now", am: "አሁን" },
  targetPathLabel: { en: "Target Path:", am: "የፋይል መንገድ፦" },
  databaseOwnerLabel: { en: "Database Owner:", am: "የዳታቤዝ ባለቤት፦" },

  // --- GENERAL SELECT PLACEHOLDER ---
  select: { en: "Select", am: "ይምረጡ" },

  // --- RANKS ---
  "ሹፌር": { en: "Driver", am: "ሹፌር" },

  // --- SECRET KEY / API KEY TOGGLE & VIEW-ONLY CONTROLS ---
  secretKeyModeLabel: { en: "Secret Key", am: "ሚስጥር ቁልፍ" },
  apiKeyModeLabel: { en: "API Key", am: "ኤፒአይ ቁልፍ" },
  viewOnlyBtn: { en: "View Only", am: "ለማየት ብቻ" },
  stopViewingBtn: { en: "Stop Viewing", am: "ማየት አቁም" },
  configureGithubFirst: {
    en: "Configure GitHub username, repository, token and file path first",
    am: "መጀመሪያ የGitHub መለያ ስም፣ ሪፖዚቶሪ፣ ቶከን እና የፋይል መንገድ ያዋቅሩ"
  },
  activeApiKeyLabel: { en: "Active API Key", am: "ንቁ ኤፒአይ ቁልፍ" },
  sharedApiKeyLabel: { en: "Shared API Key", am: "የተጋራ ኤፒአይ ቁልፍ" },
  apiKeyPlaceholder: {
    en: "Click Generate to create an API Key",
    am: "ኤፒአይ ቁልፍ ለመፍጠር አመንጭ የሚለውን ይጫኑ"
  },
  viewOnlyControlLabel: { en: "View-Only Key", am: "ለማየት ብቻ ቁልፍ" },
  viewOnlyInputPlaceholder: {
    en: "Paste a Secret Key or API Key to view...",
    am: "ለማየት የሚስጥር ቁልፍ ወይም ኤፒአይ ቁልፍ እዚህ ያስገቡ..."
  },
  apiKeyGeneratedMsg: {
    en: "New API Key generated. Click Save Key to write to database.",
    am: "አዲስ ኤፒአይ ቁልፍ ተፈጥሯል። ወደ ዳታቤዝ ለመፃፍ 'ቁልፉን አስቀምጥ' የሚለውን ይጫኑ።"
  },
  apiKeySavedMsg: {
    en: "API Key permanently saved to GitHub & dataset updated successfully!",
    am: "ኤፒአይ ቁልፍ በGitHub ላይ ተቀምጧል እና መረጃው በስኬት ተጭኗል!"
  },
  viewOnlyStartedMsg: {
    en: "View-only key applied. Dashboard will show matching datasets.",
    am: "ለማየት ብቻ ቁልፍ ተተግብሯል። ዳሽቦርዱ ተዛማጅ መረጃዎችን ያሳያል።"
  },
  viewOnlyStoppedMsg: {
    en: "View-only mode cleared. Restored your own key.",
    am: "ለማየት ብቻ ሁኔታ ተቋርጧል። የራስዎ ቁልፍ ተመልሷል።"
  },
  enterViewOnlyKeyError: {
    en: "Please enter a Secret Key or API Key to view.",
    am: "እባክዎ ለማየት የሚስጥር ቁልፍ ወይም ኤፒአይ ቁልፍ ያስገቡ።"
  },
  invalidApiKeyError: {
    en: "Invalid API Key.",
    am: "ልክ ያልሆነ ኤፒአይ ቁልፍ።"
  },
  copyApiKeyMsg: {
    en: "API Key copied to clipboard!",
    am: "ኤፒአይ ቁልፍ ወደ ቅንጥብ ሰሌዳ ተገልብጧል!"
  },
  noApiKeyToCopyMsg: {
    en: "No API Key to copy.",
    am: "የሚቀዳ ኤፒአይ ቁልፍ የለም።"
  },

  // --- DANGER ZONE CREDENTIAL CONFIRMATION ---
  dangerZoneAuthTitle: {
    en: "Credential Verification",
    am: "የመግቢያ ማረጋገጫ"
  },
  dangerZoneAuthDesc: {
    en: "Enter your username and password to authorize this Danger Zone action.",
    am: "ይህን የአደገኛ ቀጠና እርምጃ ለማረጋገጥ መለያ ስምዎን እና የይለፍ ቃልዎን ያስገቡ።"
  },
  dangerZoneAuthSystemError: {
    en: "System Security Error",
    am: "የሲስተም ደህንነት ስህተት"
  },

  // --- MARKET BUYERS & COMMITTEE MEMBERS ---
  buyersLabel: {
    en: "Who went to buy (ገዥ)",
    am: "ገዥ (ወደ ገበያ የሄዱ)"
  },
  buyerShortLabel: {
    en: "Buyer",
    am: "ገዥ"
  },
  buyers: {
    en: "Buyers",
    am: "ገዥዎች"
  },
  participatingBuyersLabel: {
    en: "Participating buyers:",
    am: "በገዥ የተሳተፉ:"
  },
  fullName: {
    en: "Full Name",
    am: "ሙሉ ስም"
  },
  role: {
    en: "Role",
    am: "ሚና"
  },
  addBuyerPlaceholder: {
    en: "Add buyer name...",
    am: "የገዥ ስም ያስገቡ..."
  },
  removeBuyer: {
    en: "Remove buyer",
    am: "ገዥን አስወግድ"
  },
  noBuyersAdded: {
    en: "No buyers added yet. Add a buyer name below.",
    am: "ገና ምንም ገዥ አልተጨመረም። ከታች የገዥ ስም ይጨምሩ።"
  },
  committeeSectionTitle: {
    en: "Committee",
    am: "ኮሚቴ"
  },
  mixedRolesMode: {
    en: "Mixed roles",
    am: "ድብልቅ ኃላፊነት"
  },
  strictRolesMode: {
    en: "Strict roles",
    am: "ጥብቅ ኃላፊነት"
  },
  mixedRolesDesc: {
    en: "Mixed: any active committee member can go to buy.",
    am: "ድብልቅ፡ ማንኛውም ንቁ የኮሚቴ አባል ለግዢ መሄድ ይችላል።"
  },
  strictRolesDesc: {
    en: "Strict: only members with role ገዥ can go to buy.",
    am: "ጥብቅ፡ የ\"ገዥ\" ኃላፊነት ያላቸው አባላት ብቻ ለግዢ ይሄዳሉ።"
  },
  whoWentToBuyLabel: {
    en: "Who went to buy",
    am: "ለግዢ የሄዱ"
  },
  noCommitteeMembersAvailable: {
    en: "No active committee members available.",
    am: "ምንም ንቁ የኮሚቴ አባል የለም።"
  },
  expiredBadge: {
    en: "Expired",
    am: "ጊዜው ያለፈበት"
  },
  inKindRationSupportTitle: {
    en: "In-Kind Ration Support & Subsidy",
    am: "የደረቅ እና እርጥብ ሬሽን ድጋፍና ድጎማ"
  },
  selectPerson: {
    en: "Select Person",
    am: "ሰው ይምረጡ"
  },
  searchPersonPlaceholder: {
    en: "Type full name to search...",
    am: "ለመፈለግ ሙሉ ስም ይጻፉ..."
  },
  noManpowerFound: {
    en: "No matching manpower found.",
    am: "ተዛማጅ የሰው ኃይል አልተገኘም።"
  },
  openAbsenceLoaded: {
    en: "Open absence loaded. Add the return date and updated amount to update this record.",
    am: "ያልተዘጋ የተመላሽ መዝገብ ተጭኗል። ይህንን መዝገብ ለማዘመን የተመለሰበትን ቀን እና አዲሱን መጠን ያስገቡ።"
  },
  stopDateLabel: {
    en: "Stop Date",
    am: "ያቋረጠበት ቀን"
  },
  stopDateLocked: {
    en: "Locked",
    am: "ተቆልፏል"
  },
  returnDateLabel: {
    en: "Return Date",
    am: "የተመለሰበት ቀን"
  },
  addReturnDateOptional: {
    en: "+ Add Return Date (Optional)",
    am: "+ የተመለሰበት ቀን ይምረጡ (አማራጭ)"
  },
  clearReturnDate: {
    en: "Clear return date",
    am: "የተመለሰበትን ቀን አጥፋ"
  },
  oldAmountLabel: {
    en: "Previous Amount",
    am: "የቀድሞ መጠን"
  },
  absentDaysLabel: {
    en: "Absent Days",
    am: "የቀረባቸው ቀናት"
  },
  daysUnit: {
    en: "days",
    am: "ቀናት"
  },
  returnDateAfterStopError: {
    en: "Return date must be after the stop date.",
    am: "የተመለሰበት ቀን ከያቋረጠበት ቀን በኋላ መሆን አለበት።"
  },
  selectPersonRequiredError: {
    en: "Please select a person from the list.",
    am: "እባክዎ ከዝርዝሩ ውስጥ ሰው ይምረጡ።"
  },
  manpowerIdLabel: {
    en: "Manpower ID",
    am: "የሰው ኃይል መለያ"
  },
  originalEndDateLabel: {
    en: "Original End Date",
    am: "የመጀመሪያ የሚያበቃበት ቀን"
  },
  openAbsenceTag: {
    en: "Open absence",
    am: "ያልተመለሰ"
  },
  saveRefundUpdate: {
    en: "Update Refund Record",
    am: "የተመላሽ መዝገቡን አዘምን"
  },
  addMember: {
    en: "Add Member",
    am: "አባል ጨምር"
  },
  editMember: {
    en: "Edit Member",
    am: "አባል አስተካክል"
  },
  departmentLabel: {
    en: "Department (የምሰራበት ክፍል)",
    am: "የምሰራበት ክፍል"
  },
  departmentPlaceholder: {
    en: "Enter department / unit...",
    am: "የሚሰራበትን ክፍል ያስገቡ..."
  },
  termLabel: {
    en: "Term (የቆይታ ጊዜ)",
    am: "የቆይታ ጊዜ"
  },
  permanentTerm: {
    en: "Permanent (ቋሚ)",
    am: "ቋሚ"
  },
  monthsTermOption: {
    en: "Number of Months",
    am: "በወራት"
  },
  monthsCountLabel: {
    en: "Months",
    am: "የወራት ብዛት"
  },
  daysRemainingLabel: {
    en: "days left",
    am: "ቀናት ቀርተዋል"
  },
  deleteMemberConfirm: {
    en: "Are you sure you want to remove this committee member?",
    am: "ይህን የኮሚቴ አባል ለማስወገድ እርግጠኛ ነዎት?"
  },
  allRoleMembersExpiredWarning: {
    en: "All members in \"{role}\" have expired. The last saved member is kept as fallback until a new active member is added.",
    am: "በ\"{role}\" ኃላፊነት ውስጥ ያሉ ሁሉም አባላት ጊዜያቸው አልፏል። አዲስ ንቁ አባል እስኪጨመር ድረስ የመጨረሻው አባል እንደ መጠባበቂያ ተይዟል።"
  },
  currentRoleBadge: {
    en: "Current",
    am: "ወቅታዊ"
  },
  selectRolePlaceholder: {
    en: "Select role",
    am: "ሚና ይምረጡ"
  },
  memberFullNameRequired: {
    en: "Full name and role are required.",
    am: "ሙሉ ስም እና ሚና መሞላት አለባቸው።"
  },
  termMonthsRequired: {
    en: "Please enter at least 1 month for a fixed-term member.",
    am: "ለጊዜያዊ የቆይታ ጊዜ እባክዎ ቢያንስ 1 ወር ያስገቡ።"
  },
  optionalLabel: {
    en: "Optional",
    am: "አማራጭ"
  },
  termEndDatePreview: {
    en: "Expires on",
    am: "የሚያበቃበት ቀን"
  },
  termTypeLabel: {
    en: "Term Type",
    am: "የቆይታ አይነት"
  },
  termMonthsFieldLabel: {
    en: "Term Months",
    am: "የወራት ብዛት"
  },
  expiredStatusLabel: {
    en: "Expired Flag",
    am: "ጊዜው ያለፈበት"
  },
  selectOrSearchName: {
    en: "Select or search a name",
    am: "ስም ይምረጡ ወይም ይፈልጉ"
  },
  searchNamePlaceholder: {
    en: "Search name...",
    am: "ስም ይፈልጉ..."
  },
  noMatchingMembers: {
    en: "No matching members found.",
    am: "ተዛማጅ አባል አልተገኘም።"
  },
  manpowerSameMonthError: {
    en: "Start date and end date must be in the same month and year.",
    am: "የመጀመሪያ ቀን እና የሚያበቃበት ቀን በአንድ ወር እና ዓመት ውስጥ መሆን አለባቸው።"
  },
  manpowerEndBeforeStartError: {
    en: "End date cannot be before start date.",
    am: "የሚያበቃበት ቀን ከመጀመሪያው ቀን በፊት መሆን አይችልም።"
  },
  manpowerInvalidDateError: {
    en: "Please enter valid Ethiopian start and end dates.",
    am: "እባክዎ ትክክለኛ የመጀመሪያ እና የሚያበቃበት ቀን ያስገቡ።"
  },
  manpowerDataCheckTitle: {
    en: "Manpower Date & Duplicate Check",
    am: "የሰው ኃይል ቀን እና ድግግሞሽ ማረጋገጫ"
  },
  crossMonthRecordsTitle: {
    en: "Records crossing two months or invalid dates",
    am: "ሁለት ወራትን የሚያቋርጡ ወይም የተሳሳተ ቀን ያላቸው መዝገቦች"
  },
  possibleDuplicatesTitle: {
    en: "Possible duplicate manpower records (same name in same month)",
    am: "ሊደጋገሙ የሚችሉ የሰው ኃይል መዝገቦች (በአንድ ወር ውስጥ ተመሳሳይ ስም)"
  },
  noCrossMonthFound: {
    en: "No records crossing two months.",
    am: "ሁለት ወራትን የሚያቋርጥ መዝገብ የለም።"
  },
  noDuplicatesFound: {
    en: "No duplicate manpower records in the same month.",
    am: "በአንድ ወር ውስጥ የተደጋገመ የሰው ኃይል መዝገብ የለም።"
  },
  crossMonthReason: {
    en: "Crosses months",
    am: "ወር ያቋርጣል"
  },
  crossMonthBadge: {
    en: "Crosses months",
    am: "ወር አቋርጧል"
  },
  duplicate: {
    en: "Duplicate",
    am: "ተመሳሳይ"
  },
  endBeforeStartReason: {
    en: "End before start",
    am: "መጨረሻ ከመጀመሪያ በፊት"
  },
  invalidDateReason: {
    en: "Invalid/missing date",
    am: "ያልተስተካከለ ቀን"
  },
  reviewInDataEditor: {
    en: "Review & Fix in Data Editor",
    am: "በመረጃ አርታዒ ውስጥ ይመልከቱና ያስተካክሉ"
  },
  manpowerIssuesFoundBanner: {
    en: "Detected {cross} cross-month record(s) and {dup} possible duplicate(s) in existing data. Review and correct them manually.",
    am: "በነባር መረጃ ውስጥ {cross} ወር የሚያቋርጡ እና {dup} ሊደጋገሙ የሚችሉ መዝገቦች ተገኝተዋል። እባክዎ እራስዎ ይመልከቱና ያስተካክሉ።"
  },
  clearDate: {
    en: "Clear date",
    am: "ቀኑን አጥፋ"
  },
  entriesCount: {
    en: "{count} entries",
    am: "{count} መዝገቦች"
  },
  priceChangePercentAxis: {
    en: "Price change (%)",
    am: "የዋጋ ለውጥ (%)"
  },
  dateMonthDayAxis: {
    en: "Date (month/day)",
    am: "ቀን (ወር/ቀን)"
  },
  expenseCategoryAxis: {
    en: "Expense category",
    am: "የወጪ አይነት"
  },
  incomeSourceAxis: {
    en: "Income source",
    am: "የገቢ ምንጭ"
  },
  budgetBasedTitle: {
    en: "Budget-based",
    am: "ከበጀት አንጻር"
  },
  calculatedFromFunds: {
    en: "Calculated from funds",
    am: "ከገንዘብ የተሰላ"
  },
  weeklyBudgetLabel: {
    en: "Weekly budget",
    am: "ሳምንታዊ በጀት"
  },
  dailyBudgetLabel: {
    en: "Daily budget",
    am: "ዕለታዊ በጀት"
  },
  daysAtDailyBudgetLabel: {
    en: "Days the cash in hand lasts",
    am: "በእጅ ያለ ገንዘብ የሚቆይበት ቀን"
  },
  programBasedTitle: {
    en: "Food program-based",
    am: "ከምግብ ፕሮግራም አንጻር"
  },
  calculatedFromProgram: {
    en: "Calculated from food program",
    am: "ከምግብ ፕሮግራም የተሰላ"
  },
  weeklyProgramCostLabel: {
    en: "Weekly program cost",
    am: "ሳምንታዊ የፕሮግራም ወጪ"
  },
  dailyProgramAvgLabel: {
    en: "Daily program avg",
    am: "ዕለታዊ ፕሮግራም"
  },
  daysCoveredByStockLabel: {
    en: "Days covered by stock",
    am: "በስቶር የሚሸፈን ቀን"
  },
  daysFedCashPlusStockLabel: {
    en: "Days fed (cash + stock)",
    am: "በገንዘብ + ስቶር የሚያስመግብ ቀን"
  },
  untilEndOfMonthLabel: {
    en: "Until end of month",
    am: "እስከ ወሩ መጨረሻ"
  },
  missingIngredientPricesNote: {
    en: "{count} ingredients have no price",
    am: "{count} ንጥረ ነገሮች ዋጋ የላቸውም"
  },
  noRecipesEnteredMsg: {
    en: "No food recipes entered",
    am: "የምግብ ሬሲፒ አልተሞላም"
  },
  comparisonSectionTitle: {
    en: "Comparison",
    am: "ንጽጽር"
  },
  fullMonthComparisonLabel: {
    en: "Full month",
    am: "ለሙሉ ወር"
  },
  remainingDaysComparisonLabel: {
    en: "Remaining days",
    am: "ለቀሩት ቀናት"
  },
  incomeShortLabel: {
    en: "Income",
    am: "ገቢ"
  },
  programShortLabel: {
    en: "Program",
    am: "ፕሮግራም"
  },
  resourcesShortLabel: {
    en: "Resources",
    am: "ሀብት"
  },
  needShortLabel: {
    en: "Need",
    am: "ፍላጎት"
  },
  // --- MEAL PLANNER & RECIPE MEAL SELECTOR ---
  mealAllDay: {
    en: "All day",
    am: "ሙሉ ቀን"
  },
  mealTypeLabel: {
    en: "Meal",
    am: "ምግብ"
  },
  mealPlannerBtn: {
    en: "Meal Planner",
    am: "የምግብ እቅድ ማስያ"
  },
  mealPlannerTitle: {
    en: "Meal Planner Calculator",
    am: "የምግብ እቅድ ማስያ"
  },
  plannedHeadcountLabel: {
    en: "Planned headcount",
    am: "የታቀደ የሰው ብዛት"
  },
  useCurrentHeadcountBtn: {
    en: "Use current",
    am: "የአሁኑን ተጠቀም"
  },
  costOfLivingLevelLabel: {
    en: "Cost-of-living level (1–5)",
    am: "የኑሮ ውድነት ደረጃ (1–5)"
  },
  costOfLivingExplain: {
    en: "Each level reduces the daily amount of ingredients by that percentage (except items marked 'Do not reduce'). Percentages are decided by you.",
    am: "እያንዳንዱ ደረጃ የዕለታዊ የንጥረ ነገሮችን መጠን በተመረጠው መቶኛ ይቀንሳል ('አትቀንስ' ከተባሉት በስተቀር)። መቶኛውን እርስዎ ይወስናሉ።"
  },
  levelNameLabel: {
    en: "Level name",
    am: "የደረጃ ስም"
  },
  levelDescLabel: {
    en: "Short description",
    am: "አጭር መግለጫ"
  },
  reductionPercentLabel: {
    en: "Reduction % (0–100)",
    am: "ቅናሽ % (0–100)"
  },
  editLevelsToggle: {
    en: "Edit all 5 levels",
    am: "ሁሉንም 5 ደረጃዎች አስተካክል"
  },
  hideLevelsToggle: {
    en: "Hide level editor",
    am: "የደረጃ ማስተካከያ ደብቅ"
  },
  searchItemsPlannerPlaceholder: {
    en: "Search items from recipes or store inventory...",
    am: "ከሬሲፒ ወይም ከስቶር ዕቃዎች ይፈልጉ..."
  },
  tapItemToAddHint: {
    en: "Tap an item to add it to the plan",
    am: "ወደ እቅዱ ለመጨመር ዕቃውን ይንኩ"
  },
  recipeSourceTag: {
    en: "Recipe",
    am: "ሬሲፒ"
  },
  inventorySourceTag: {
    en: "Store",
    am: "ስቶር"
  },
  alreadySelectedTag: {
    en: "Added",
    am: "ተመርጧል"
  },
  noMatchingItemsFound: {
    en: "No matching items found",
    am: "የሚዛመድ ዕቃ አልተገኘም"
  },
  doNotReduceLabel: {
    en: "Do not reduce",
    am: "አትቀንስ"
  },
  perPersonPerDayLabel: {
    en: "Per person / day",
    am: "በሰው በቀን"
  },
  dailyAvgColLabel: {
    en: "Daily avg",
    am: "ዕለታዊ አማካይ"
  },
  weeklyColLabel: {
    en: "Weekly",
    am: "ሳምንታዊ"
  },
  monthlyColLabel: {
    en: "Monthly",
    am: "ወርሃዊ"
  },
  unitPriceColLabel: {
    en: "Unit price",
    am: "የአንዱ ዋጋ"
  },
  noPriceLabel: {
    en: "No price",
    am: "ዋጋ የለም"
  },
  plannerTotalsTitle: {
    en: "Estimated Totals (Priced items)",
    am: "ጠቅላላ ግምታዊ ወጪ (ዋጋ ያላቸው)"
  },
  unpricedItemsCountLine: {
    en: "{count} selected item(s) have no price",
    am: "{count} የተመረጡ ዕቃዎች ዋጋ የላቸውም"
  },
  mealDailyAvgBreakdownTitle: {
    en: "Average daily cost by meal",
    am: "የእያንዳንዱ ምግብ ዕለታዊ አማካይ ወጪ"
  },
  monthlyCostComparisonTitle: {
    en: "Monthly cost comparison",
    am: "የወር ወጪ ንጽጽር"
  },
  plannedMonthlyCostLabel: {
    en: "Planned monthly cost",
    am: "የታቀደ ወርሃዊ ወጪ"
  },
  moneyInHandLabel: {
    en: "Money in hand",
    am: "በእጅ ያለ ገንዘብ"
  },
  totalIncomeLabel: {
    en: "Total income",
    am: "ጠቅላላ ገቢ"
  },
  differenceLabel: {
    en: "Difference",
    am: "ልዩነት"
  },
  savedPlansTitle: {
    en: "Saved Plans",
    am: "የተቀመጡ እቅዶች"
  },
  savePlanAsPlaceholder: {
    en: "Plan name...",
    am: "የእቅድ ስም..."
  },
  saveAsBtn: {
    en: "Save As",
    am: "በስም አስቀምጥ"
  },
  loadPlanBtn: {
    en: "Load",
    am: "ጫን"
  },
  renamePlanBtn: {
    en: "Rename",
    am: "ስም ቀይር"
  },
  clearWorkingStateBtn: {
    en: "Clear current plan",
    am: "የአሁኑን እቅድ አጽዳ"
  },
  clearWorkingStateConfirm: {
    en: "Clear all selected items and reset the current working plan?",
    am: "የተመረጡ ዕቃዎችን በሙሉ አጥፍተው የአሁኑን እቅድ ባዶ ማድረግ ይፈልጋሉ?"
  },
  deletePlanConfirm: {
    en: "Delete saved plan \"{name}\"?",
    am: "\"{name}\" የተባለውን የተቀመጠ እቅድ መሰረዝ ይፈልጋሉ?"
  },
  noSavedPlansMsg: {
    en: "No saved plans yet",
    am: "እስካሁን የተቀመጠ እቅድ የለም"
  },
  noSelectedPlannerItemsMsg: {
    en: "Search above and tap items to add them to the meal plan table.",
    am: "ከላይ ይፈልጉ እና ወደ እቅዱ ሰንጠረዥ ለመጨመር ዕቃዎችን ይንኩ።"
  },
  readOnlyModePlannerNotice: {
    en: "View-only mode: you can calculate freely, but changes are not saved.",
    am: "የንባብ-ብቻ ሁኔታ፦ ማስላት ይችላሉ፣ ነገር ግን ለውጦች አይቀመጡም።"
  },
  autoSavedLabel: {
    en: "Auto-saved",
    am: "በራስ-ሰር ይቀመጣል"
  },
  plannerMainTabLabel: {
    en: "Plan Calculator",
    am: "እቅድ ማስያ"
  },
  substituteTabLabel: {
    en: "Substitute",
    am: "ምትክ"
  },
  fairComparisonNote: {
    en: "Calculated using the same planned headcount ({headcount}) and level (#{level}, -{pct}%) on both sides.",
    am: "ሁለቱም ወገኖች በተመሳሳይ የታቀደ የሰው ብዛት ({headcount}) እና የኑሮ ውድነት ደረጃ (#{level}, -{pct}%) ተሰልተዋል።"
  },
  currentProgramTextLabel: {
    en: "Current food program text",
    am: "የአሁኑ የምግብ ፕሮግራም ጽሑፍ"
  },
  noProgramTextMsg: {
    en: "No program text entered",
    am: "የተጻፈ የምግብ ፕሮግራም የለም"
  },
  noRecipeForDayMealMsg: {
    en: "No original recipe for this day and meal. You can still build a substitute list below.",
    am: "ለዚህ ቀን እና ምግብ የተቀመጠ ሬሲፒ የለም። ከታች የምትክ ዝርዝር መሥራት ይችላሉ።"
  },
  originalRecipeTitle: {
    en: "Original Recipe",
    am: "ዋናው ሬሲፒ"
  },
  substituteVersionTitle: {
    en: "Substitute Version",
    am: "ምትክ"
  },
  replaceItemBtn: {
    en: "Replace",
    am: "ቀይር"
  },
  replacingTargetHint: {
    en: "Replacing: {item}",
    am: "በመቀየር ላይ፦ {item}"
  },
  replacedFromLabel: {
    en: "Replaces: {item}",
    am: "ምትክ ለ፦ {item}"
  },
  addSubstituteItemPlaceholder: {
    en: "Search item to add or replace (recipes & store)...",
    am: "ለመጨመር ወይም ለመቀየር ዕቃ ይፈልጉ (ከሬሲፒ እና ስቶር)..."
  },
  resetDayMealSubBtn: {
    en: "Reset this meal",
    am: "ይህን ምግብ መልስ"
  },
  partialTotalBadge: {
    en: "Partial",
    am: "ከፊል"
  },
  excludedUnpricedLine: {
    en: "Excluded (no price): {items}",
    am: "ዋጋ ስለሌላቸው ያልተካተቱ፦ {items}"
  },
  sideTotalLabel: {
    en: "Total",
    am: "ጠቅላላ"
  },
  substituteDiffLabel: {
    en: "Difference (Substitute − Original)",
    am: "ልዩነት (ምትክ − ዋናው)"
  },
  thisSubEffectTitle: {
    en: "Effect of this substitution",
    am: "የዚህ ምትክ ውጤት"
  },
  weeklyDiffLabel: {
    en: "Weekly difference (1×/week)",
    am: "ሳምንታዊ ልዩነት (በሳምንት 1 ጊዜ)"
  },
  monthlyDiffLabel: {
    en: "Monthly difference",
    am: "ወርሃዊ ልዩነት"
  },
  currentPlanDailyLabel: {
    en: "Current plan daily avg",
    am: "የአሁኑ እቅድ ዕለታዊ አማካይ"
  },
  newPlanDailyLabel: {
    en: "New plan daily avg",
    am: "አዲሱ የእቅድ ዕለታዊ አማካይ"
  },
  activeSubstitutionsTitle: {
    en: "Active substitutions",
    am: "ንቁ ምትኮች"
  },
  noActiveSubstitutionsMsg: {
    en: "No substitutions added yet. Edit any item above or add a new item to save a substitution.",
    am: "እስካሁን የተጨመረ ምትክ የለም። ምትክ ለመያዝ ከላይ ያለውን ዕቃ ይቀይሩ ወይም አዲስ ይጨምሩ።"
  },
  combinedEffectTitle: {
    en: "Combined effect of all substitutions",
    am: "የሁሉም ምትኮች ጥምር ውጤት"
  },
  currentPlanWeeklyLabel: {
    en: "Current plan weekly total",
    am: "የአሁኑ እቅድ ሳምንታዊ ድምር"
  },
  newPlanWeeklyLabel: {
    en: "New plan weekly total",
    am: "አዲሱ እቅድ ሳምንታዊ ድምር"
  },
  currentPlanMonthlyLabel: {
    en: "Current plan monthly total",
    am: "የአሁኑ እቅድ ወርሃዊ ድምር"
  },
  newPlanMonthlyLabel: {
    en: "New plan monthly total",
    am: "አዲሱ እቅድ ወርሃዊ ድምር"
  },
  substituteOnlyCostTitle: {
    en: "Substitute cost (no original recipe)",
    am: "የምትክ ወጪ (ዋና ሬሲፒ የለም)"
  },
  substitutionsCountTag: {
    en: "{count} sub(s)",
    am: "{count} ምትክ"
  },
  priceChangeSectionTitle: {
    en: "Price Change",
    am: "የዋጋ ለውጥ"
  },
  overallPlanPriceChangeLabel: {
    en: "Overall plan monthly cost change",
    am: "የእቅዱ ጠቅላላ ወርሃዊ የዋጋ ለውጥ"
  },
  previousPricesCostLabel: {
    en: "At previous prices",
    am: "በቀድሞ ዋጋ"
  },
  latestPricesCostLabel: {
    en: "At latest prices",
    am: "በአዲሱ ዋጋ"
  },
  onlyHistoryIncludedNote: {
    en: "Only items with at least 2 compatible Market purchases are included.",
    am: "ቢያንስ 2 ተመሳሳይ መለኪያ ያላቸው የገበያ ግዢዎች ያላቸው ዕቃዎች ብቻ ተካተዋል።"
  },
  priceChangeExcludedLine: {
    en: "Left out (fewer than 2 purchases or unit mismatch): {count}",
    am: "ያልተካተቱ (ከ2 ያነሰ ግዢ ወይም የተለያየ መለኪያ): {count}"
  },
  topPriceMoversTitle: {
    en: "Top 5 items by price change (%)",
    am: "ከፍተኛ የዋጋ ለውጥ ያሳዩ 5 ዕቃዎች (%)"
  },
  noPriceChangeMoversMsg: {
    en: "No price change among compared items.",
    am: "በተነጻጸሩ ዕቃዎች መካከል የዋጋ ለውጥ የለም።"
  },
  noPriceHistoryForChangeMsg: {
    en: "No items have 2 matching Market purchases yet.",
    am: "እስካሁን 2 ተመሳሳይ የገበያ ግዢ ያለው ዕቃ የለም።"
  },
  previousPriceShortLabel: {
    en: "Prev",
    am: "ቀድሞ"
  },
  latestPriceShortLabel: {
    en: "Latest",
    am: "አዲስ"
  },
  levelSuggestionTitle: {
    en: "Level suggestion",
    am: "የደረጃ ጥቆማ"
  },
  thresholdRowPrefix: {
    en: "If overall increase is at least",
    am: "ጠቅላላ ጭማሪው ቢያንስ"
  },
  thresholdRowSuffix: {
    en: "% suggest level",
    am: "% ከሆነ ደረጃ"
  },
  suggestedLevelResultLine: {
    en: "Suggested level: {level} ({name})",
    am: "የተጠቆመ ደረጃ: {level} ({name})"
  },
  useSuggestedLevelBtn: {
    en: "Use this level",
    am: "ይህን ደረጃ ተጠቀም"
  },
  thresholdsEmptyNotice: {
    en: "Set thresholds first to see a level suggestion.",
    am: "የደረጃ ጥቆማ ለማየት መጀመሪያ የመቶኛ መነሻዎችን ያስገቡ።"
  },
  noThresholdReachedNotice: {
    en: "Current overall change ({pct}) has not reached any configured threshold.",
    am: "የአሁኑ ጠቅላላ ለውጥ ({pct}) የተቀመጠውን መነሻ አልደረሰም።"
  },
  notEnoughHistoryForSuggestionNotice: {
    en: "Not enough price history to calculate a level suggestion.",
    am: "ደረጃ ለመጠቆም በቂ የዋጋ ታሪክ የለም።"
  },
  levelSuggestionDisclaimerNote: {
    en: "This suggestion comes only from recipe item price changes and ignores supply, season, or anything else.",
    am: "ይህ ጥቆማ ከሬሲፒ ዕቃዎች የዋጋ ለውጥ ብቻ የተገኘ ሲሆን አቅርቦትን፣ ወቅትን ወይም ሌላ ነገር አያካትትም።"
  },

  // --- QR ACCESS PRINT SHEET ---
  qrPrintOrg: {
    en: "Ethiopian Air Force",
    am: "የኢትዮጵያ አየር ኃይል"
  },
  qrPrintFullName: {
    en: "ARMS — Auditing & Ration Management System",
    am: "ARMS — Auditing & Ration Management System"
  },
  qrPrintPurpose: {
    en: "ይህ ስርዓት የገቢ፣ የወጪ፣ የግዢ እና የሬሽን ክምችት መዝገቦችን ለመከታተል የሚያገለግል ነው።",
    am: "ይህ ስርዓት የገቢ፣ የወጪ፣ የግዢ እና የሬሽን ክምችት መዝገቦችን ለመከታተል የሚያገለግል ነው።"
  },
  qrPrintHeading: {
    en: "Dining Hall Transparency System",
    am: "የግብር ቤት ወጪና ገቢ መከታተያ ስርዓት"
  },
  qrPrintScanInstruction: {
    en: "Point your phone camera at the code and open the link.",
    am: "QR ኮዱን ስካን በማድረግ ወደሚመጣው ሊንክ ይሂዱ"
  },
  qrPrintCanCheckTitle: {
    en: "Why should I scan this QR code?",
    am: "የ QR ኮዱን ለምን ስካን አደርጋለሁ?"
  },
  qrPrintWhyAnswer: {
    en: "So that as a diner you can follow the committee's overall operations and activities.",
    am: "ተመጋቢ እንደመሆንዎ መጠን የኮሚቴውን አጠቃላይ አሠራርና እንቅስቃሴ መከታተል እንዲችሉ ነው።"
  },
  qrPrintGroup1Title: {
    en: "1. Income Activity",
    am: "1. የገቢ እንቅስቃሴ"
  },
  qrPrintGroup1_1: {
    en: "To see the total income collected from manpower",
    am: "ከሰው ኃይል የተገኘውን አጠቃላይ ገቢ ለማየት"
  },
  qrPrintGroup1_2: {
    en: "To confirm your name is on the diners list and check others",
    am: "ስምዎ በተመጋቢዎች ዝርዝር ውስጥ መኖሩን ለማረጋገጥና የሌሎችንም ለማጣራት"
  },
  qrPrintGroup1_3: {
    en: "To know the total manpower currently dining",
    am: "አሁን እየተመገበ ያለውን አጠቃላይ የሰው ኃይል ለማወቅ"
  },
  qrPrintGroup1_4: {
    en: "To see the budget each diner submitted (relative to days dined)",
    am: "እያንዳንዱ ተመጋቢ ያስረከበውን በጀት (ከተመገበባቸው ቀናት አኳያ) ለማየት"
  },
  qrPrintGroup1_5: {
    en: "To see transit diners",
    am: "የትራንዚት ተመጋቢዎችን ለማየት"
  },
  qrPrintGroup1_6: {
    en: "To see sales, subsidy, and budget transfer income",
    am: "የሽያጭ፣ የድጎማና የበጀት ዝውውር ገቢዎችን ለማየት"
  },
  qrPrintGroup2Title: {
    en: "2. Expenditure Activity",
    am: "2. የወጪ እንቅስቃሴ"
  },
  qrPrintGroup2_1: {
    en: "To see the list of purchased items and their prices",
    am: "የተገዙ ዕቃዎችን ዝርዝርና ዋጋቸውን ለማየት"
  },
  qrPrintGroup2_2: {
    en: "To know by whom and when they were purchased",
    am: "በማንና መቼ እንደተገዙ ለማወቅ"
  },
  qrPrintGroup2_3: {
    en: "To see budget refunds given to those going on duty",
    am: "ለሥራ ለሚሄዱ የሚሰጥ የበጀት ተመላሽን ለማየት"
  },
  qrPrintGroup2_4: {
    en: "To know store stock and cash on hand",
    am: "የዕቃ ቤት ክምችትንና በእጅ ያለውን ገንዘብ ለማወቅ"
  },
  qrPrintGroup3Title: {
    en: "3. Completed Audits",
    am: "3. የተሠሩ ኦዲቶች"
  },
  qrPrintGroup3_1: {
    en: "To see the overall monthly audit",
    am: "የወሩን አጠቃላይ ኦዲት ለማየት"
  },
  qrPrintGroup3_2: {
    en: "To see audits done on periodic buyers",
    am: "በየጊዜው ስለሚገዙ ገዥዎች የተሠራ ኦዲትን ለማየት"
  },
  qrPrintGroup3_3: {
    en: "To see audits of past months",
    am: "ያለፉ ወራትን ኦዲት ለማየት"
  },
  qrPrintReportNotice: {
    en: "If you notice anything unusual, we remind you to report it to the committee or the concerned body.",
    am: "የተለየ ነገር ካስተዋሉ ለኮሚቴው ወይም ለሚመለከተው አካል እንዲያመላክቱ እናሳስባለን።"
  },
  qrPrintViewOnlyNote: {
    en: "This is view-only; nothing can be changed.",
    am: "ይህ ለማየት ብቻ ነው፤ መረጃ መቀየር አይቻልም።"
  },
  qrPrintMonthFilterNote: {
    en: "Use the filter on the dashboard to change the month.",
    am: "የእያንዳንዱን ወር ሪፖርት ለማየት ከዳሽቦርድ ገጽ ላይ ያለውን የወር ማጣሪያ ይጠቀሙ።"
  },
  qrPrintIssuedBy: {
    en: "Issued by the office",
    am: "በኦዲተር አንዱዓለም ኮሪያ የተሰራ"
  },
  viewModeOn: {
    en: "View mode is ON",
    am: "የማየት ሁነታ በርቷል"
  },
  viewModeExit: {
    en: "Exit",
    am: "ውጣ"
  },
  refreshDataFailed: {
    en: "Could not refresh data",
    am: "ዳታውን ማዘመን አልተቻለም"
  },
  updatedAtLabel: {
    en: "Updated",
    am: "ተዘምኗል"
  },
  refreshDataTooltip: {
    en: "Refresh data",
    am: "ዳታ አዘምን"
  },
  backupNowTitle: {
    en: "Backup Now",
    am: "ባካፕ አሁን"
  },
  restoreNowTitle: {
    en: "Restore Now",
    am: "መልስ አሁን"
  },
  undoLastRestoreBtn: {
    en: "Undo last restore",
    am: "የመጨረሻውን መልስ ቀልብስ"
  },
  backupNowExplain: {
    en: "The data on this device will REPLACE the file on GitHub. Newer data on GitHub will be lost.",
    am: "በዚህ መሣሪያ ላይ ያለው ዳታ በGitHub ላይ ያለውን ፋይል ይተካል። በGitHub ላይ ያለው አዲስ ዳታ ከዚህ ያነሰ ከሆነ ይጠፋል።"
  },
  restoreNowExplain: {
    en: "The file on GitHub will REPLACE the data on this device. Unsynced changes on this device will be lost.",
    am: "በGitHub ላይ ያለው ፋይል በዚህ መሣሪያ ላይ ያለውን ዳታ ይተካል። ያልተመሳሰሉ የዚህ መሣሪያ ለውጦች ይጠፋሉ።"
  },
  undoLastRestoreExplain: {
    en: "The copy of this device's data saved before the last restore will REPLACE the current data on this device.",
    am: "ከመጨረሻው መልስ በፊት የተቀመጠው የዚህ መሣሪያ ዳታ አሁን ያለውን ዳታ ይተካል።"
  },
  comparisonCloud: {
    en: "Cloud",
    am: "Cloud"
  },
  comparisonThisDevice: {
    en: "This device",
    am: "ይህ መሣሪያ"
  },
  comparisonSavedCopy: {
    en: "Saved copy",
    am: "የተቀመጠ ቅጂ"
  },
  comparisonRecord: {
    en: "Records",
    am: "መዝገብ"
  },
  cloudLastUpdated: {
    en: "Last cloud update",
    am: "የመጨረሻ Cloud ማሻሻያ"
  },
  cloudMetaLoading: {
    en: "Loading cloud info...",
    am: "የCloud መረጃ በመጫን ላይ..."
  },
  cloudMetaUnavailable: {
    en: "Could not load cloud info. You can still continue.",
    am: "የCloud መረጃ ማንበብ አልተቻለም። አሁንም መቀጠል ይችላሉ።"
  },
  backupFewerRecordsWarning: {
    en: "This device has fewer records than Cloud in:",
    am: "ይህ መሣሪያ ከCloud ያነሱ መዝገቦች አሉት:"
  },
  restoreMoreRecordsWarning: {
    en: "This device has more records than Cloud in:",
    am: "ይህ መሣሪያ ከCloud የበለጡ መዝገቦች አሉት:"
  },
  backupRestoreReadOnlyNote: {
    en: "Backup and restore are not available in view-only mode.",
    am: "ባካፕ እና መልስ በማየት ሁነታ ላይ አይገኙም።"
  },
  undoRestoreSuccess: {
    en: "Previous local data restored successfully.",
    am: "የቀደመው የመሣሪያ ዳታ በተሳካ ሁኔታ ተመልሷል።"
  },
  undoRestoreMissing: {
    en: "No saved pre-restore copy found.",
    am: "ከመልስ በፊት የተቀመጠ ቅጂ አልተገኘም።"
  },
  tokenExpiryDateLabel: {
    en: "Token expiry date",
    am: "የቶክን ማብቂያ ቀን"
  },
  tokenExpiryModeAuto: {
    en: "Auto from GitHub",
    am: "ከ GitHub በራስ"
  },
  tokenExpiryModeManual: {
    en: "Enter date",
    am: "ቀን አስገባ"
  },
  tokenExpiryModeNone: {
    en: "No expiration",
    am: "ጊዜ አይገድበውም"
  },
  tokenExpiryReadFromGitHub: {
    en: "Read from GitHub",
    am: "ከ GitHub የተነበበ"
  },
  tokenExpirySourceLabel: {
    en: "Active",
    am: "ንቁ ምንጭ"
  },
  tokenExpirySourceGitHub: {
    en: "From GitHub",
    am: "ከ GitHub"
  },
  tokenExpirySourceManual: {
    en: "Entered manually",
    am: "በእጅ የተሞላ"
  },
  tokenExpirySourceNone: {
    en: "No expiration",
    am: "ገደብ የለውም"
  },
  tokenExpirySourceUnknown: {
    en: "Unknown",
    am: "አልታወቀም"
  },
  tokenExpirySaved: {
    en: "Saved",
    am: "ተቀምጧል"
  },
  tokenExpiryDaysLeftSuffix: {
    en: "days left",
    am: "ቀን ይቀራል"
  },
  tokenExpiryGregorianLabel: {
    en: "Gregorian",
    am: "ግሪጎሪያን"
  },
  accessKeyTokenExpiresPrefix: {
    en: "Token in this key expires",
    am: "የዚህ ቁልፍ ቶከን የሚያበቃው"
  },
  accessKeyTokenNoExpiry: {
    en: "Token in this key: No expiration",
    am: "የዚህ ቁልፍ ቶከን: ገደብ የለውም"
  },
  rateLimitReadAtPrefix: {
    en: "Read at",
    am: "እስከ"
  },
  rateLimitReadAtSuffix: {
    en: "",
    am: "የተነበበ"
  },
  statusOk: {
    en: "OK",
    am: "ደህና"
  },
  statusNeedsAttention: {
    en: "Needs attention",
    am: "ትኩረት ይፈልጋል"
  },
  statusProblem: {
    en: "Problem",
    am: "ችግር አለ"
  },
  statusAllChecksOk: {
    en: "All checks passed",
    am: "ሁሉም ፍተሻዎች ደህና ናቸው"
  },
  statusSyncNotConfigured: {
    en: "Sync not configured",
    am: "ማመሳሰል አልተዋቀረም"
  },
  statusInternetLabel: {
    en: "Internet",
    am: "ኢንተርኔት"
  },
  statusInternetOk: {
    en: "Connected",
    am: "ተገናኝቷል"
  },
  statusOffline: {
    en: "Offline",
    am: "ከመስመር ውጭ"
  },
  statusGitHubLabel: {
    en: "GitHub connection",
    am: "የGitHub ግንኙነት"
  },
  statusGitHubChecking: {
    en: "Checking...",
    am: "በመፈተሽ ላይ..."
  },
  statusGitHubOk: {
    en: "Connected",
    am: "ተገናኝቷል"
  },
  statusGitHubUnauthorized: {
    en: "Token invalid, expired, or revoked",
    am: "ቶክኑ ልክ ያልሆነ፣ ጊዜው ያለፈበት ወይም የተሰረዘ ነው"
  },
  statusGitHubRateLimit: {
    en: "GitHub rate limit reached",
    am: "የGitHub ጥያቄ ገደብ ተደርሷል"
  },
  statusGitHubForbidden: {
    en: "No permission for this repository",
    am: "ለዚህ ሪፖዚቶሪ ፈቃድ የለም"
  },
  statusGitHubNotFound: {
    en: "Repository not found or no access",
    am: "ሪፖዚቶሪው አልተገኘም ወይም መዳረሻ የለም"
  },
  statusGitHubTimeout: {
    en: "GitHub request timed out",
    am: "የGitHub ጥያቄ ጊዜው አልፏል"
  },
  statusGitHubError: {
    en: "Could not reach GitHub",
    am: "GitHub ጋር መገናኘት አልተቻለም"
  },
  statusWritePermLabel: {
    en: "Write permission",
    am: "የመጻፍ ፈቃድ"
  },
  statusWritePermOk: {
    en: "Token can write",
    am: "ቶክኑ መጻፍ ይችላል"
  },
  statusWritePermWarn: {
    en: "Token cannot write while sync is on",
    am: "ማመሳሰል በርቶ ሳለ ቶክኑ መጻፍ አይችልም"
  },
  statusDataFileLabel: {
    en: "Data file",
    am: "የዳታ ፋይል"
  },
  statusDataFileOk: {
    en: "Available",
    am: "ይገኛል"
  },
  statusDataFileNotFound: {
    en: "Data file not found at path",
    am: "የዳታ ፋይሉ በተመረጠው መንገድ አልተገኘም"
  },
  statusDataFileReadError: {
    en: "Could not read data file",
    am: "የዳታ ፋይሉን ማንበብ አልተቻለም"
  },
  statusTokenExpiryLabel: {
    en: "Token expiry",
    am: "የቶክን ማብቂያ"
  },
  statusTokenExpired: {
    en: "Token has expired",
    am: "የቶክኑ ጊዜ አልፏል"
  },
  statusTokenExpiresSoon: {
    en: "Token expires in days:",
    am: "ቶክኑ የሚያበቃበት ቀሪ ቀናት:"
  },
  statusTokenExpiryOkDays: {
    en: "Days remaining:",
    am: "ቀሪ ቀናት:"
  },
  statusRateLimitLabel: {
    en: "Rate limit",
    am: "የጥያቄ ገደብ"
  },
  statusRateLimitRemaining: {
    en: "Remaining:",
    am: "ቀሪ:"
  },
  statusRateLimitLow: {
    en: "Rate limit nearly used. Remaining:",
    am: "የጥያቄ ገደብ ሊያልቅ ነው። ቀሪ:"
  },
  statusLastSyncLabel: {
    en: "Last sync",
    am: "የመጨረሻ ማመሳሰል"
  },
  statusLastSyncNever: {
    en: "No sync recorded yet",
    am: "እስካሁን ማመሳሰል አልተመዘገበም"
  },
  statusLastSyncFailed: {
    en: "Last sync attempt failed",
    am: "የመጨረሻው የማመሳሰል ሙከራ አልተሳካም"
  },
  unsyncedBannerText: {
    en: "Changes have not been uploaded to GitHub yet",
    am: "ለውጦች ገና ወደ GitHub አልተጫኑም"
  },
  uploadNowBtn: {
    en: "Upload now",
    am: "አሁን ጫን"
  },
  syncingNowLabel: {
    en: "Uploading...",
    am: "በመጫን ላይ..."
  },
  monthMismatchWarning: {
    en: "Selected month does not match the file's month; changes will not be uploaded",
    am: "የተመረጠው ወር ከፋይሉ ወር ጋር አይመሳሰልም፤ ለውጦች አይጫኑም"
  },
  syncErrOffline: {
    en: "No internet connection during upload",
    am: "በመጫን ጊዜ የኢንተርኔት ግንኙነት አልነበረም"
  },
  syncErrTimeout: {
    en: "Upload timed out after 20 seconds",
    am: "መጫኑ ከ20 ሰከንድ በኋላ ጊዜው አልፏል"
  },
  syncErrRateLimit: {
    en: "GitHub rate or secondary limit reached; will retry later",
    am: "የGitHub የጥያቄ ገደብ ተደርሷል፤ ቆይቶ እንደገና ይሞክራል"
  },
  syncErrServer: {
    en: "GitHub server error; will retry automatically",
    am: "የGitHub ሰርቨር ስህተት፤ በራስ-ሰር እንደገና ይሞክራል"
  },
  syncErrAuth: {
    en: "Invalid GitHub token (401). Please update it in Database Administration.",
    am: "የGitHub ቶክን ልክ አይደለም (401)። እባክዎ በዳታቤዝ አስተዳደር ያድሱት።"
  },
  syncErrForbidden: {
    en: "Invalid GitHub token or no write permission (403).",
    am: "የGitHub ቶክን ልክ አይደለም ወይም የመጻፍ ፈቃድ የለም (403)።"
  },
  syncErrNotFound: {
    en: "Repository or file path not found (404).",
    am: "ሪፖዚቶሪው ወይም የፋይሉ መንገድ አልተገኘም (404)።"
  },
  syncErrConflict: {
    en: "Conflict with remote file (409/422).",
    am: "ከGitHub ፋይል ጋር ግጭት ተፈጥሯል (409/422)።"
  },
  syncErrNotConfigured: {
    en: "GitHub sync is not configured.",
    am: "የGitHub ማመሳሰል አልተዋቀረም።"
  },
  buildVersionLabel: {
    en: "Build",
    am: "ስሪት"
  },
  unsyncedReplaceTitle: {
    en: "You have unsynced changes; upload them first?",
    am: "ያልተጫኑ ለውጦች አሉ፤ መጀመሪያ ይጫኑ?"
  },
  unsyncedUploadFirst: {
    en: "Upload first then continue",
    am: "መጀመሪያ ጫን ከዚያ ቀጥል"
  },
  unsyncedContinueLose: {
    en: "Continue without uploading (changes will be lost)",
    am: "ያለ መጫን ቀጥል (ለውጦቹ ይጠፋሉ)"
  },
  unsyncedGoBack: {
    en: "Go back",
    am: "ተመለስ"
  },
  statusLastRefreshLabel: {
    en: "Last data refresh",
    am: "የመጨረሻ የዳታ እድሳት"
  },
  statusViewOnlyAuthError: {
    en: "Token or key is no longer valid (401/403)",
    am: "ቶክኑ ወይም ቁልፉ ከአሁን በኋላ አይሰራም (401/403)"
  },
  statusViewOnlyRefreshPending: {
    en: "Waiting for first refresh",
    am: "የመጀመሪያውን እድሳት በመጠበቅ ላይ"
  },
  statusDataAvailableLabel: {
    en: "Data available",
    am: "ዳታ መኖር"
  },
  statusDataUnreadable: {
    en: "Loaded data is unreadable",
    am: "የተጫነው ዳታ ማንበብ አልተቻለም"
  },
  statusNoDataThisMonth: {
    en: "No data for this month",
    am: "ለዚህ ወር ዳታ የለም"
  },
  statusDataAvailableOk: {
    en: "Loaded for this month",
    am: "ለዚህ ወር ተጭኗል"
  },
  statusDataProblemsLabel: {
    en: "Data problems",
    am: "የዳታ ችግሮች"
  },
  statusDataProblemsOk: {
    en: "No manpower date or duplicate issues",
    am: "የሰው ኃይል ቀን ወይም ድግግሞሽ ችግር የለም"
  },
  statusCrossMonthCount: {
    en: "Cross-month manpower:",
    am: "ወር የዘለለ ሰው ኃይል:"
  },
  statusDuplicatePeopleCount: {
    en: "Duplicate people:",
    am: "የተደገሙ ሰዎች:"
  },
  goToDataEditor: {
    en: "Open Data Editor",
    am: "ዳታ አርታዒን ክፈት"
  },
  statusLocalStorageLabel: {
    en: "Local storage",
    am: "የመሣሪያ ማከማቻ"
  },
  statusLocalStorageHigh: {
    en: "Local storage above 80%",
    am: "የመሣሪያ ማከማቻ ከ80% በላይ ነው"
  },
  statusRecheckBtn: {
    en: "Check again",
    am: "እንደገና ፈትሽ"
  },
  statusLastCheckedLabel: {
    en: "Checked at",
    am: "የተፈተሸበት ሰዓት"
  },

  // --- VIEWER FINDER (READ-ONLY) ---
  vf_entryTitle: { en: "Find information", am: "መረጃ ይፈልጉ" },
  vf_entrySubtitle: {
    en: "Find manpower, income, spending and audits easily",
    am: "የሰው ኃይል፣ ገቢ፣ ወጪ እና ኦዲት በቀላሉ ያግኙ"
  },
  vf_comingSoon: { en: "Coming soon", am: "በቅርቡ" },
  vf_catManpower: { en: "Manpower", am: "የሰው ኃይል" },
  vf_catIncome: { en: "Income", am: "ገቢ" },
  vf_catExpenses: { en: "Expenses & Market", am: "ወጪ እና ገበያ" },
  vf_catStore: { en: "Store", am: "ዕቃ ቤት" },
  vf_catPrices: { en: "Price Changes", am: "የዋጋ ለውጥ" },
  vf_catAudits: { en: "Audits", am: "ኦዲት" },
  vf_catManpowerDesc: {
    en: "See diners by name, payment type and command",
    am: "ተመጋቢዎችን በስም፣ በክፍያ ዓይነት እና በኮማንድ ለማየት"
  },
  vf_catIncomeDesc: {
    en: "See sales, subsidy and transfer income",
    am: "የሽያጭ፣ የድጎማ እና የዝውውር ገቢዎችን ለማየት"
  },
  vf_catExpensesDesc: {
    en: "See purchased items, buyers and their prices",
    am: "የተገዙ ዕቃዎችን፣ ገዥዎችን እና ዋጋቸውን ለማየት"
  },
  vf_catStoreDesc: {
    en: "See store stock and orders",
    am: "በዕቃ ቤት ያለ ክምችት እና ትዕዛዞችን ለማየት"
  },
  vf_catPricesDesc: {
    en: "See which market items rose or fell in price",
    am: "የገበያ ዕቃዎች ዋጋ መጨመርና መቀነስን ለማየት"
  },
  vf_catAuditsDesc: {
    en: "See the month's audit and the market list",
    am: "የወሩን ኦዲት እና የገበያ ዝርዝር ለማየት"
  },
  vf_back: { en: "Back", am: "ተመለስ" },
  vf_close: { en: "Close", am: "ዝጋ" },
  vf_all: { en: "All", am: "ሁሉም" },
  vf_month: { en: "Month", am: "ወር" },
  vf_year: { en: "Year", am: "ዓመት" },
  vf_searchPlaceholder: {
    en: "Search name or exact amount...",
    am: "ስም ወይም ትክክለኛ የገንዘብ መጠን ይፈልጉ..."
  },
  vf_typeLabel: { en: "Type", am: "ዓይነት" },
  vf_commandLabel: { en: "Command", am: "ኮማንድ" },
  vf_typePayroll: { en: "Payroll", am: "ፔይሮል" },
  vf_typeFullCash: { en: "Full Cash", am: "ሙሉ ከፋይ" },
  vf_typeHalfCash: { en: "Half Cash", am: "ተቆራራጭ ከፋይ" },
  vf_typeTransient: { en: "Transient", am: "ትራንዚት" },
  vf_typePension: { en: "Pension", am: "ጡረታ" },
  vf_typeOthers: { en: "Others", am: "ሌሎች" },
  vf_cmdAirForce: { en: "Air Force", am: "አየር ኃይል" },
  vf_cmdGroundForce: { en: "Ground Force", am: "ምድር ኃይል" },
  vf_cmdNavy: { en: "Navy", am: "ባሕር ኃይል" },
  vf_cmdSpecialForce: { en: "Special Force", am: "ልዩ ኃይል" },
  vf_cmdCommando: { en: "Commando", am: "ኮማንዶ" },
  vf_cmdCivil: { en: "Civil", am: "ሲቪል" },
  vf_cmdOthers: { en: "Others", am: "ሌሎች" },
  vf_summaryTitle: { en: "Summary", am: "ማጠቃለያ" },
  vf_peopleCount: { en: "People found", am: "የተገኙ ሰዎች" },
  vf_totalPaid: { en: "Total amount", am: "ጠቅላላ መጠን" },
  vf_groupedPayments: { en: "Grouped payments", am: "ዝርዝር ክፍያ" },
  vf_grandTotal: { en: "Grand total", am: "አጠቃላይ ድምር" },
  vf_byType: { en: "By type", am: "በዓይነት" },
  vf_noResults: {
    en: "No matching records found.",
    am: "የሚዛመድ መረጃ አልተገኘም።"
  },
  vf_fullName: { en: "Full name", am: "ሙሉ ስም" },
  vf_rank: { en: "Rank", am: "ማዕረግ" },
  vf_fromDate: { en: "From date", am: "ከቀን" },
  vf_toDate: { en: "To date", am: "እስከ ቀን" },
  vf_amount: { en: "Amount", am: "የገንዘብ መጠን" },
  vf_description: { en: "Description", am: "መግለጫ" },
  vf_statusLabel: { en: "Period status", am: "የጊዜ ሁኔታ" },
  vf_statusCurrent: { en: "Current", am: "እየተመገበ ያለ" },
  vf_statusFinished: { en: "Finished", am: "የተጠናቀቀ" },
  vf_statusUpcoming: { en: "Upcoming", am: "የሚመጣ" },
  vf_readOnlyFooter: {
    en: "View-only mode • Ethiopian calendar",
    am: "ለማየት ብቻ • የኢትዮጵያ ቀን አቆጣጠር"
  },

  // --- VIEWER FINDER: INCOME, EXPENSES, REFUNDS & STORE ---
  vf_recordCount: { en: "Records", am: "መዝገቦች" },
  vf_groupedLines: { en: "Grouped summary", am: "ዝርዝር ማጠቃለያ" },
  vf_date: { en: "Date", am: "ቀን" },
  vf_fromDay: { en: "From day", am: "ከቀን" },
  vf_toDay: { en: "To day", am: "እስከ ቀን" },
  vf_itemName: { en: "Item name", am: "የዕቃ ስም" },
  vf_quantity: { en: "Quantity", am: "ብዛት" },
  vf_unit: { en: "Unit", am: "መለኪያ" },
  vf_unitPrice: { en: "Unit price", am: "ነጠላ ዋጋ" },
  vf_total: { en: "Total", am: "ጠቅላላ" },
  vf_birr: { en: "Birr", am: "ብር" },
  vf_clearFilters: { en: "Clear", am: "አጽዳ" },

  // Income
  vf_incTabSales: { en: "Sales", am: "ሽያጭ" },
  vf_incTabSubsidies: { en: "Subsidies", am: "ድጎማ" },
  vf_incTabTransfers: { en: "Transfers", am: "ዝውውር" },
  vf_incSearchPlaceholder: {
    en: "Search item, source or description...",
    am: "ዕቃ፣ ምንጭ ወይም መግለጫ ይፈልጉ..."
  },
  vf_subTypeAll: { en: "All", am: "ሁሉም" },
  vf_subTypeFinancial: { en: "Financial", am: "ገንዘብ" },
  vf_subTypeFood: { en: "Food", am: "ምግብ" },
  vf_subFinancialTotal: { en: "Financial total (Birr)", am: "የገንዘብ ድጎማ ድምር (ብር)" },
  vf_subFoodCount: { en: "Food records", am: "የምግብ ድጎማ መዝገቦች" },
  vf_subFoodGroupedTitle: {
    en: "Food quantities (not added to Birr)",
    am: "የምግብ ብዛት (ወደ ብር ድምር አይጨመርም)"
  },
  vf_source: { en: "Source", am: "ምንጭ" },
  vf_transferMonthOnlyNote: {
    en: "Transfers are filtered by month name only",
    am: "ዝውውሮች በወር ስም ብቻ የተጣሩ ናቸው"
  },
  vf_transferFrom: { en: "From month", am: "ከወር" },
  vf_transferTo: { en: "To month", am: "እስከ ወር" },

  // Expenses & Market + Refunds
  vf_expTabExpenses: { en: "Expenses", am: "ወጪዎች" },
  vf_expTabRefunds: { en: "Refunds", am: "የበጀት ተመላሽ" },
  vf_expCatMarket: { en: "Market", am: "ገበያ" },
  vf_expCatWage: { en: "Wage", am: "ደመወዝ" },
  vf_expCatOther: { en: "Other", am: "ሌሎች" },
  vf_expBuyerLabel: { en: "Buyer", am: "ገዥ" },
  vf_expBuyerSearchPlaceholder: { en: "Filter buyer name...", am: "የገዥ ስም ይፈልጉ..." },
  vf_expItemSearchPlaceholder: { en: "Search item name...", am: "የዕቃ ስም ይፈልጉ..." },
  vf_expRefundSearchPlaceholder: {
    en: "Search name, rank or command...",
    am: "ስም፣ ማዕረግ ወይም ኮማንድ ይፈልጉ..."
  },
  vf_expSortLabel: { en: "Sort by cost", am: "በወጪ ደርድር" },
  vf_expSortHigh: { en: "Highest first", am: "ከፍተኛ መጀመሪያ" },
  vf_expSortLow: { en: "Lowest first", am: "ዝቅተኛ መጀመሪያ" },
  vf_expDateFilter: { en: "Specific day", am: "የተወሰነ ቀን" },
  vf_expTotalCost: { en: "Total cost", am: "ጠቅላላ ወጪ" },
  vf_expByCategory: { en: "By category", am: "በምድብ" },
  vf_expBuyerPanelTitle: { en: "Buyer summary", am: "የገዥ ማጠቃለያ" },
  vf_expTripsCount: { en: "Trips", am: "የገበያ ጉዞዎች" },
  vf_expDates: { en: "Dates", am: "ቀናት" },
  vf_expItemsBought: { en: "Items bought", am: "የተገዙ ዕቃዎች" },
  vf_expTotalSpent: { en: "Total spent", am: "ጠቅላላ ወጪ" },
  vf_expCoBuyers: { en: "Co-buyers (same dates)", am: "አብረው የሄዱ ገዥዎች" },
  vf_expNone: { en: "None", am: "የለም" },
  vf_expItemPanelTitle: { en: "Item summary", am: "የዕቃ ማጠቃለያ" },
  vf_expTotalQty: { en: "Total quantity", am: "ጠቅላላ ብዛት" },
  vf_expUnitPrices: { en: "Unit prices", am: "ነጠላ ዋጋዎች" },
  vf_expBuyersLabel: { en: "Buyers", am: "ገዥዎች" },
  vf_expWorkerName: { en: "Worker", am: "ሠራተኛ" },
  vf_expWorkerPosition: { en: "Position", am: "ኃላፊነት" },
  vf_expReason: { en: "Reason", am: "ምክንያት" },
  vf_refundTotal: { en: "Total refunds", am: "ጠቅላላ ተመላሽ" },
  vf_refundStopDate: { en: "Stop date", am: "ያቆመበት ቀን" },
  vf_refundReturnDate: { en: "Return date", am: "የተመለሰበት ቀን" },

  // Store
  vf_storeTabInventory: { en: "Inventory", am: "ክምችት" },
  vf_storeTabTransfer: { en: "Transfer", am: "ወደ ቀጣይ ወር" },
  vf_storeTabOrders: { en: "Orders", am: "ትዕዛዞች" },
  vf_storeSearchPlaceholder: { en: "Search item name...", am: "የዕቃ ስም ይፈልጉ..." },
  vf_storeOrderSearchPlaceholder: {
    en: "Search item or buyer...",
    am: "ዕቃ ወይም ገዥ ይፈልጉ..."
  },
  vf_storeTotalValue: { en: "Total value", am: "ጠቅላላ ዋጋ" },
  vf_storeOrderPending: { en: "Pending", am: "በመጠባበቅ ላይ" },
  vf_storeOrderCompleted: { en: "Completed", am: "የተጠናቀቀ" },
  vf_storeOrdersGroupedTitle: {
    en: "Ordered quantities",
    am: "የታዘዙ ዕቃዎች ብዛት"
  },
  vf_storeOrdersNoPriceNote: {
    en: "Orders do not record unit prices or Birr totals",
    am: "ትዕዛዞች ነጠላ ዋጋ ወይም የብር ድምር አይይዙም"
  },

  // Price Changes
  vf_priceSearchPlaceholder: {
    en: "Search item name...",
    am: "የዕቃ ስም ይፈልጉ..."
  },
  vf_priceRisingTitle: {
    en: "Rising",
    am: "እየጨመሩ ያሉ"
  },
  vf_priceFallingTitle: {
    en: "Falling",
    am: "እየቀነሱ ያሉ"
  },
  vf_priceRisingCount: {
    en: "Rising items",
    am: "እየጨመሩ ያሉ ዕቃዎች"
  },
  vf_priceFallingCount: {
    en: "Falling items",
    am: "እየቀነሱ ያሉ ዕቃዎች"
  },
  vf_pricePreviousLabel: {
    en: "Previous price",
    am: "የቀድሞ ዋጋ"
  },
  vf_priceLatestLabel: {
    en: "Latest price",
    am: "የቅርብ ጊዜ ዋጋ"
  },
  vf_priceChangeLabel: {
    en: "Change",
    am: "ልዩነት"
  },
  vf_pricePrevDateLabel: {
    en: "Previous date",
    am: "የቀድሞ ግዥ ቀን"
  },
  vf_priceLatestDateLabel: {
    en: "Latest date",
    am: "የቅርብ ግዥ ቀን"
  },
  vf_priceChartTitle: {
    en: "Price history (last 12 up to selected month)",
    am: "የዋጋ ታሪክ (እስከ ተመረጠው ወር የመጨረሻ 12 ግዥዎች)"
  },
  vf_priceChartHint: {
    en: "Tap an item to view its price trend chart.",
    am: "የዋጋ ለውጥ ግራፉን ለማየት አንድ ዕቃ ይንኩ።"
  },
  vf_priceNoChanges: {
    en: "No rising or falling items with an earlier purchase found for this month.",
    am: "በዚህ ወር ከቀድሞ ግዥ ጋር ሲነጻጸር የጨመረ ወይም የቀነሰ ዕቃ አልተገኘም።"
  },
  vf_priceNoneInGroup: {
    en: "None",
    am: "የለም"
  },
  vf_priceHistoryNote: {
    en: "Compared with each item's previous Market purchase across all earlier dates.",
    am: "የእያንዳንዱ ዕቃ የመጨረሻ የገበያ ግዥ ዋጋ ከቀድሞው ግዥ ዋጋው ጋር ተነጻጽሯል።"
  },

  // Audit
  vf_auditViewMonthBtn: {
    en: "View month audit",
    am: "የወሩን ኦዲት ይመልከቱ"
  },
  vf_auditHint: {
    en: "Open the existing Audit page for the selected month. Print and download remain there.",
    am: "ለተመረጠው ወር ያለውን የኦዲት ገጽ ይከፍታል። ማተምና ማውረድ እዚያው ገጽ ላይ ይገኛሉ።"
  },
  vf_auditPreviousMonthsTitle: {
    en: "Months with records",
    am: "መዝገብ ያላቸው ወራት"
  },
  vf_auditNoMonths: {
    en: "No months with records found.",
    am: "መዝገብ ያላቸው ወራት አልተገኙም።"
  },
  vf_backToList: {
    en: "Back to list",
    am: "ወደ ዝርዝር ተመለስ"
  },
  vf_unitPerson: { en: "person", am: "ሰው" },
  vf_unitPeople: { en: "people", am: "ሰው" },
  vf_unitRecord: { en: "record", am: "መዝገብ" },
  vf_unitRecords: { en: "records", am: "መዝገብ" },
  vf_unitTrip: { en: "trip", am: "ጉዞ" },
  vf_unitTrips: { en: "trips", am: "ጉዞ" },
  vf_expSearchAllPlaceholder: {
    en: "Search item or worker name...",
    am: "የዕቃ ወይም የሠራተኛ ስም ይፈልጉ..."
  },
  vf_expSearchWagePlaceholder: {
    en: "Search worker name or reason...",
    am: "የሠራተኛ ስም ወይም ምክንያት ይፈልጉ..."
  },
  vf_expSearchOtherPlaceholder: {
    en: "Search description...",
    am: "መግለጫ ይፈልጉ..."
  },
  vf_auditTabAutomated: {
    en: "System Audit",
    am: "የሲስተም ኦዲት"
  },
  vf_auditTabMarketHistory: {
    en: "Market History",
    am: "የገበያ ዝርዝር"
  },
  vf_notYetPaidLabel: {
    en: "Not yet paid",
    am: "ገና አልከፈሉም"
  },
  vf_notYetPaidGroup: {
    en: "Not yet paid",
    am: "ገና ያልከፈሉ"
  },
  vf_paAuditTitle: {
    en: "Price change audit",
    am: "የዋጋ ለውጥ ኦዲት"
  },
  vf_paScopeThisMonth: {
    en: "This month",
    am: "በዚህ ወር"
  },
  vf_paScopeUntilMonth: {
    en: "Total up to this month",
    am: "እስከዚህ ወር ድረስ ጠቅላላ"
  },
  vf_paExtraCostTitle: {
    en: "Extra cost (due to rises)",
    am: "ተጨማሪ ወጪ (በጭማሪ ምክንያት)"
  },
  vf_paSavingTitle: {
    en: "Gain (due to drops)",
    am: "የተገኘ ትርፍ (በቅናሽ ምክንያት)"
  },
  vf_paNetResultTitle: {
    en: "Net result",
    am: "የተጣራ ውጤት"
  },
  vf_paVerdictMore: {
    en: "The market is costing us more",
    am: "ገበያው ተጨማሪ ወጪ እያስወጣን ነው"
  },
  vf_paVerdictSaving: {
    en: "The market is saving us money",
    am: "ገበያው እየጠቀመን ነው"
  },
  vf_paVerdictEqual: {
    en: "Rises and drops are equal; no net loss",
    am: "ጭማሪና ቅናሽ እኩል ናቸው፤ ምንም ኪሳራ የለም"
  },
  vf_paTopExtraTitle: {
    en: "Top 3 items costing the most extra",
    am: "ከፍተኛ ተጨማሪ ወጪ ያስወጡ ዕቃዎች"
  },
  vf_paExplanation: {
    en: "Compared with each item's first purchase price: purchased quantity × price difference.",
    am: "ከእያንዳንዱ ዕቃ የመጀመሪያ ግዥ ዋጋ ጋር ተነጻጽሮ፣ የተገዛው ብዛት × የዋጋ ልዩነት ነው።"
  },
  vf_paSinglePurchaseNote: {
    en: "{n} items were not compared because they have only one purchase.",
    am: "{n} ዕቃዎች አንድ ግዥ ብቻ ስላላቸው አልተነጻጸሩም"
  },
  vf_paAll: { en: "All", am: "ሁሉም" },
  vf_paRising: { en: "Rising", am: "እየጨመሩ ያሉ" },
  vf_paFalling: { en: "Falling", am: "እየቀነሱ ያሉ" },
  vf_paUnchanged: { en: "Unchanged", am: "ያልተለወጡ" },
  vf_paSortLabel: { en: "Sort by", am: "ደርድር በ" },
  vf_paSortExtra: { en: "Largest extra cost", am: "ትልቅ ተጨማሪ ወጪ" },
  vf_paSortPct: { en: "Largest change (%)", am: "ትልቅ ለውጥ (%)" },
  vf_paSortName: { en: "By name", am: "በስም" },
  vf_paFromWord: { en: "From", am: "ከ" },
  vf_paToWord: { en: "to", am: "ወደ" },
  vf_paLow: { en: "Lowest", am: "ዝቅተኛ" },
  vf_paHigh: { en: "Highest", am: "ከፍተኛ" },
  vf_paRangeDiff: { en: "Difference", am: "ልዩነት" },
  vf_paAverage: { en: "Average", am: "አማካይ" },
  vf_paLatestVsAvg: { en: "Latest vs average", am: "የመጨረሻው ከአማካይ ጋር" },
  vf_paPurchaseCount: { en: "Purchases", am: "የግዥ ብዛት" },
  vf_paLastStepLabel: { en: "Vs previous purchase", am: "ካለፈው ግዥ ጋር" },
  vf_paExtraShort: { en: "Extra cost", am: "ተጨማሪ ወጪ" },
  vf_paSavingShort: { en: "Gain", am: "የተገኘ ትርፍ" },
  vf_paNotBoughtThisMonth: { en: "Not bought this month", am: "በዚህ ወር አልተገዛም" },
  vf_paBottomNote: {
    en: "Comparison is separated by item name and measurement. The baseline is each item's first recorded purchase price.",
    am: "ንጽጽሩ በዕቃው ስም እና መለኪያ የተለየ ነው። ማነጻጸሪያው የዕቃው የመጀመሪያ ግዥ ዋጋ ነው።"
  },
  vf_paNoMatchingItems: {
    en: "No matching compared items found.",
    am: "የሚዛመዱ የተነጻጸሩ ዕቃዎች አልተገኙም።"
  },
  ce_badgeCredit: { en: "Credit", am: "በዱቤ" },
  ce_badgeCreditCancelled: { en: "Credit cancelled", am: "ዱቤ ተሰርዟል" },
  ce_creditEaterTitle: { en: "Credit Eater", am: "በዱቤ ተመጋቢ" },
  ce_peopleCount: { en: "{n} people", am: "{n} ሰው" },
  ce_accumulatedSoFar: { en: "Credit accrued so far:", am: "እስካሁን የተጠራቀመ ዱቤ:" },
  ce_earlierUnpaid: { en: "Unpaid from earlier months:", am: "ከቀደሙ ወራት ያልተከፈለ:" },
  ce_rateUnknown: { en: "Daily rate unknown", am: "ዕለታዊ ዋጋ አልታወቀም" },
  ce_incomeAmountHint: {
    en: "If the amount is left empty, the person eats on credit and the daily rate is calculated automatically.",
    am: "መጠን ባዶ ከተተወ በዱቤ ተመጋቢ ይሆናል፤ ዕለታዊ ዋጋው በራሱ ይሰላል።"
  },
  de_confirmPayment: { en: "Confirm payment", am: "ክፍያ አረጋግጥ" },
  de_confirmPaymentTitle: { en: "Confirm credit payment", am: "የዱቤ ክፍያ አረጋግጥ" },
  de_cancelCredit: { en: "Cancel credit", am: "ዱቤ ሰርዝ" },
  de_cancelCreditTitle: { en: "Cancel credit", am: "ዱቤ ሰርዝ" },
  de_cancelCreditPrompt: {
    en: "If this person left without paying, their credit will be cancelled and this money will not enter the main balance. Do you want to continue?",
    am: "ይህ ሰው ሳይከፍል ከሆነ ዱቤው ይሰረዛል፤ ይህ ገንዘብ ወደ ዋናው ገንዘብ አይገባም። መቀጠል ይፈልጋሉ?"
  },
  de_cancelNoteLabel: { en: "Note (optional)", am: "ማስታወሻ (አማራጭ)" },
  de_restoreCancellation: { en: "Restore cancellation", am: "ሰረዛውን መልስ" },
  de_filterCancelledCredit: { en: "Cancelled credit", am: "የተሰረዘ ዱቤ" },
  de_allMonthsToggle: { en: "All months", am: "ሁሉም ወራት" },
  de_cancelledWithDate: { en: "Credit cancelled ({date})", am: "ዱቤ ተሰርዟል ({date})" },
  de_amountMustBePositive: { en: "Enter an amount greater than 0.", am: "ከ0 የሚበልጥ መጠን ያስገቡ።" },
  de_typeAmountHint: {
    en: "Daily rate is unknown. Type the payment amount.",
    am: "ዕለታዊ ዋጋ አልታወቀም፤ የክፍያውን መጠን ይጻፉ።"
  },
  de_creditCalcLine: {
    en: "{days} days × {rate} birr = {amount} birr",
    am: "{days} ቀን × {rate} ብር = {amount} ብር"
  },
  de_creditDaysLabel: { en: "{days} days", am: "{days} ቀን" },
  vf_creditSummaryLine: {
    en: "Credit eaters — {n} people; credit accrued so far {amount} birr",
    am: "በዱቤ ተመጋቢ — {n} ሰው፤ እስካሁን የተጠራቀመ ዱቤ {amount} ብር"
  },
  vf_creditSummaryLineUnknown: {
    en: "Credit eaters — {n} people; credit accrued so far —",
    am: "በዱቤ ተመጋቢ — {n} ሰው፤ እስካሁን የተጠራቀመ ዱቤ —"
  },
  vf_creditCardLine: {
    en: "Credit — {days} days × {rate} birr = {amount} birr",
    am: "በዱቤ — {days} ቀን × {rate} ብር = {amount} ብር"
  },
  vf_creditCardUnknown: {
    en: "Credit — Daily rate unknown",
    am: "በዱቤ — ዕለታዊ ዋጋ አልታወቀም"
  },
  mv_netShort: { en: "Net", am: "የተጣራ" },
  mv_comparedWithFirstNote: {
    en: "Compared with each item's first purchase price",
    am: "ከእያንዳንዱ ዕቃ የመጀመሪያ ግዥ ዋጋ ጋር ሲነጻጸር"
  },
  mv_itemsComparedCount: {
    en: "{n} items compared",
    am: "{n} ዕቃዎች ተነጻጸሩ"
  },
  mv_prevPurchaseArrow: {
    en: "Previous: {prevPrice} birr ({prevDate}) ← Now: {newPrice} birr",
    am: "ካለፈው ግዥ: {prevPrice} ብር ({prevDate}) ← አሁን: {newPrice} ብር"
  },
  mv_stepCompareNote: {
    en: "Percentages compare each item with its previous purchase by name and measurement.",
    am: "መቶኛው በዕቃው ስም እና መለኪያ ካለፈው ግዥ ጋር የተነጻጸረ ነው።"
  },
  mv_inflationShort: { en: "Inflation", am: "የዋጋ ንረት" },
  mv_scopeSelectedMonth: { en: "Selected month", am: "የተመረጠው ወር" },
  mv_netExtraLine: {
    en: "Net: {amount} birr extra cost",
    am: "የተጣራ: {amount} ብር ተጨማሪ ወጪ"
  },
  mv_netSavingLine: {
    en: "Net: {amount} birr gain",
    am: "የተጣራ: {amount} ብር የተገኘ ትርፍ"
  },
  mv_netEqualLine: {
    en: "Net: no difference",
    am: "የተጣራ: ምንም ልዩነት የለም"
  },
  mv_infoAriaLabel: {
    en: "About market rise and fall",
    am: "ስለ ገበያ ጭማሪ እና ቅናሽ"
  },
  mv_infoRiseDesc: {
    en: "The extra share (%) we paid, due to items whose price rose, on top of what we would have paid if every item had been bought at its first purchase price.",
    am: "ባለፈው ግዥ ዋጋቸው የጨመሩ ዕቃዎች ምክንያት፣ ሁሉንም ዕቃ በመጀመሪያ ዋጋው ብንገዛ ከምንከፍለው ብር ላይ ተጨማሪ የከፈልነው ድርሻ (%)።"
  },
  mv_infoFallDesc: {
    en: "The share (%) gained due to price drops against that same base.",
    am: "በዋጋ ቅናሽ ምክንያት ከዚያው መሠረት ላይ ያገኘነው ትርፍ ድርሻ (%)።"
  },
  mv_infoExtraDesc: {
    en: "Extra birr paid due to price rises = quantity × price difference.",
    am: "በጭማሪ ምክንያት ተጨማሪ የከፈልነው ብር = ብዛት × የዋጋ ልዩነት።"
  },
  mv_infoSavingDesc: {
    en: "Birr gained due to price drops = quantity × price difference.",
    am: "በቅናሽ ምክንያት ያገኘነው ብር = ብዛት × የዋጋ ልዩነት።"
  },
  mv_infoNetDesc: {
    en: "The result when extra cost is compared with gain.",
    am: "ተጨማሪ ወጪ ከተገኘ ትርፍ ሲነጻጸር ውጤቱ።"
  },
  mv_infoFootnote: {
    en: "Both percentages use the same base, so whichever birr amount is larger also has the larger percentage. Comparisons use each item's first purchase price. The chart instead compares items with their previous purchase.",
    am: "ሁለቱ መቶኛዎች በአንድ መሠረት ላይ ይሰላሉ፤ ስለዚህ ብሩ የበለጠ ከሆነ መቶኛውም ይበልጣል። ከእያንዳንዱ ዕቃ የመጀመሪያ ግዥ ዋጋ ጋር ይነጻጸራል። ግራፉ ግን ዕቃዎችን ከቀዳሚው ግዥ ጋር ያነጻጽራል።"
  },
  pi_viewByItem: { en: "By item", am: "በዕቃ" },
  pi_viewByTime: { en: "Over time", am: "በጊዜ" },
  pi_filterAll: { en: "All", am: "ሁሉም" },
  pi_filterRise: { en: "Inflation only", am: "የዋጋ ንረት ብቻ" },
  pi_filterFall: { en: "Deflation only", am: "የዋጋ ቅናሽ ብቻ" },
  pi_measureBirr: { en: "In birr", am: "በብር" },
  pi_measurePct: { en: "In %", am: "በ%" },
  pi_tagRise: { en: "Rise", am: "ንረት" },
  pi_tagFall: { en: "Drop", am: "ቅናሽ" },
  pi_showAll: { en: "Show all ({n})", am: "ሁሉንም አሳይ ({n})" },
  pi_showLess: { en: "Show less", am: "አሳንስ" },
  pi_noCompared: {
    en: "No compared items in this scope",
    am: "በዚህ ክልል የሚነጻጸር ዕቃ የለም"
  },
  pi_firstPrice: { en: "First price", am: "የመጀመሪያ ዋጋ" },
  pi_reconcileRise: { en: "Rise", am: "ንረት" },
  pi_reconcileFall: { en: "Drop", am: "ቅናሽ" },
  pi_reconcileNet: { en: "Net", am: "የተጣራ" },
  pi_reconcileOffsetNote: {
    en: "At the item level, rises and drops cancel each other out, so the totals can differ from the tiles above; the net amount is equal.",
    am: "በዕቃ ደረጃ ንረትና ቅናሽ ተቀናንሰዋል፤ ስለዚህ ከላይ ካሉት ሳጥኖች ድምር ሊለይ ይችላል፤ የተጣራው ግን እኩል ነው።"
  },
  pi_zeroLine: { en: "No difference", am: "ምንም ልዩነት የለም" },
  pi_axisExtraTop: { en: "Extra cost ↑", am: "ተጨማሪ ወጪ ↑" },
  pi_axisGainBottom: { en: "Gain ↓", am: "ትርፍ ↓" },
  pi_qtyLabel: { en: "Qty", am: "ብዛት" },
  pi_priceLabel: { en: "Price", am: "ዋጋ" },
  de_paidLabel: { en: "Paid", am: "የተከፈለ" },
  de_searchHint: {
    en: "Press space twice, Enter, or tap + to add a filter.",
    am: "ማጣሪያ ለመጨመር ሁለት ጊዜ space ይጫኑ፣ ወይም Enter ወይም + ይንኩ።"
  },
  de_clearAllFilters: { en: "Clear all", am: "ሁሉንም አጽዳ" },
  de_addFilter: { en: "Add filter", am: "ማጣሪያ ጨምር" },
  de_removeFilter: { en: "Remove filter", am: "ማጣሪያ አስወግድ" },
  de_bulkEditBtn: { en: "Edit all ({n})", am: "ሁሉንም አስተካክል ({n})" },
  de_bulkTitle: { en: "Bulk Edit Manpower", am: "የሰው ኃይል በአንድ ጊዜ ማስተካከያ" },
  de_bulkSafetyLine: {
    en: "Changes apply only to the filtered records. Before using 'Add', confirm the filter contains only the right people.",
    am: "ለውጡ በተጣሩት መዝገቦች ላይ ብቻ ይተገበራል። 'ጨምር' የሚለውን ከመጠቀምዎ በፊት ማጣሪያው ትክክለኛዎቹን ሰዎች ብቻ እንደያዘ ያረጋግጡ።"
  },
  de_bulkEndDateLabel: { en: "End Date", am: "የማብቂያ ቀን" },
  de_bulkAmountLabel: { en: "Amount (Birr)", am: "መጠን (ብር)" },
  de_bulkNoChange: { en: "No change", am: "ምንም አይቀየር" },
  de_bulkSetEndDay: { en: "Set end date to day...", am: "ማብቂያ ቀን ወደ ቀን ... አድርግ" },
  de_bulkExtendEndDays: { en: "Extend end date by ... days", am: "ማብቂያ ቀንን ... ቀን ጨምር" },
  de_bulkSetAmount: { en: "Set amount to ...", am: "መጠኑን ... አድርግ" },
  de_bulkAddAmount: { en: "Add ... Birr", am: "... ብር ጨምር" },
  de_bulkDayPlaceholder: { en: "Day (e.g. 30)", am: "ቀን (ለምሳሌ 30)" },
  de_bulkDaysPlaceholder: { en: "Days to add (e.g. 15)", am: "የሚጨመሩ ቀናት (ለምሳሌ 15)" },
  de_bulkBirrPlaceholder: { en: "Amount in Birr (e.g. 1500)", am: "ብር (ለምሳሌ 1500)" },
  de_bulkSelectAll: { en: "Select all", am: "ሁሉንም ምረጥ" },
  de_bulkSelectNone: { en: "Select none", am: "ምንም አትምረጥ" },
  de_bulkWillChange: { en: "{m} records will change", am: "{m} መዝገቦች ይቀየራሉ" },
  de_bulkTotalSummary: {
    en: "Total: {old} Birr → {new} Birr ({diff} Birr)",
    am: "ጠቅላላ: {old} ብር → {new} ብር ({diff} ብር)"
  },
  de_bulkExceedsMonthEnd: { en: "Exceeds the end of the month", am: "ከወሩ ማብቂያ ይበልጣል" },
  de_bulkEndBeforeStart: { en: "End date cannot be before start date", am: "ማብቂያ ቀን ከመነሻ ቀን በፊት ሊሆን አይችልም" },
  de_bulkInvalidDate: { en: "Invalid date", am: "ትክክለኛ ያልሆነ ቀን" },
  de_bulkCrossMonth: { en: "Dates must stay in the same month", am: "ቀናቱ በተመሳሳይ ወር መሆን አለባቸው" },
  de_bulkDaysInvalid: { en: "Enter a whole number of days (0 or more)", am: "ትክክለኛ የቀን ብዛት ያስገቡ (0 ወይም በላይ)" },
  de_bulkDayInvalid: { en: "Enter a valid day number (1 or more)", am: "ትክክለኛ ቀን ያስገቡ (1 ወይም በላይ)" },
  de_bulkAmountInvalid: { en: "Amount must be greater than 0", am: "መጠኑ ከ 0 መብለጥ አለበት" },
  de_bulkApplyBtn: { en: "Apply change ({m})", am: "ለውጡን ተግብር ({m})" },
  de_bulkConfirmTitle: { en: "Confirm Bulk Edit", am: "የጅምላ ማስተካከያ አረጋግጥ" },
  de_bulkConfirmMessage: {
    en: "{m} records will be changed. Do you want to continue?",
    am: "{m} መዝገቦች ይቀየራሉ። መቀጠል ይፈልጋሉ?"
  },
  de_bulkNoFilterWarning: {
    en: "No filter is active; this change will apply to all {n} records in this month.",
    am: "ምንም ማጣሪያ የለም፤ ለውጡ የዚህ ወር ሁሉም {n} መዝገቦች ላይ ይተገበራል።"
  },
  de_bulkUpdatedToast: { en: "{m} records updated", am: "{m} መዝገቦች ተቀይረዋል" },
  de_bulkUndoBtn: { en: "Undo", am: "ተመለስ" },
  de_bulkUndoneToast: { en: "Restored", am: "ተመልሷል" },
  de_bulkUndoSkippedNote: {
    en: "{k} records were not restored because they were edited elsewhere after the change.",
    am: "{k} መዝገቦች ከተቀየሩ በኋላ በሌላ ስለተስተካከሉ አልተመለሱም።"
  },
  de_bulkStaleExcludedNote: {
    en: "{k} records were skipped because they changed before applying.",
    am: "{k} መዝገቦች ከመተግበሩ በፊት ስለተቀየሩ ተዘለዋል።"
  },
  commonItemsBtn: { en: "Common Items", am: "የጋራ ዕቃዎች" },
  commonRecipeTitle: { en: "Common Items (Every Day)", am: "የጋራ ዕቃዎች (ለሁሉም ቀን)" },
  commonRecipeSubtitle: {
    en: "Items entered here are automatically included every day; no need to write them on each day.",
    am: "እዚህ የተመዘገቡ ዕቃዎች በየቀኑ በራሳቸው ይገባሉ፤ በየቀኑ መጻፍ አያስፈልግም።"
  },
  commonRecipeAutoIncluded: {
    en: "Common Items (auto-included)",
    am: "የጋራ ዕቃዎች (በራስ የገቡ)"
  },
  commonBadge: { en: "Common", am: "የጋራ" },
  commonOverriddenBadge: { en: "Overridden", am: "ተተክቷል" },
  commonDifferentMealWarning: {
    en: "A similar item exists in Common Items; both will be counted.",
    am: "ተመሳሳይ ዕቃ በጋራ ዕቃዎች ውስጥ አለ፤ ሁለቱም ይቆጠራሉ።"
  },
  rationOnlyCommonNotice: {
    en: "This day has no recipe of its own; showing common items only.",
    am: "ለዚህ ቀን የራሱ አዘገጃጀት የለም፤ የጋራ ዕቃዎች ብቻ ናቸው።"
  },
  copyFromAnotherDay: { en: "Copy from another day", am: "ከሌላ ቀን ቅዳ" },
  copySheetTitle: { en: "Copy Recipe", am: "አዘገጃጀት ቅዳ" },
  copySourceDay: { en: "Source Day", am: "ምንጭ ቀን" },
  copySourceMeal: { en: "Source Meal", am: "ምንጭ ምግብ" },
  copySourceMealAny: { en: "All", am: "ሁሉም" },
  copyAllMealsBanner: {
    en: "All meals will be copied from {day}",
    am: "ሁሉም ምግቦች ከ{day} ይቀዳሉ"
  },
  copyModeReplace: { en: "Replace existing", am: "ያሉትን ተካ" },
  copyModeAdd: { en: "Add to existing", am: "ወደ ያሉት ጨምር" },
  copyScaledNotice: {
    en: "Amounts scaled for {targetBase} people",
    am: "መጠኑ ለ{targetBase} ሰው ተስተካክሏል"
  },
  copyNoOtherRecipes: {
    en: "No other recipe is recorded",
    am: "ሌላ የተመዘገበ ምግብ የለም"
  },
  copyNoItemsInMeal: {
    en: "No items in the selected meal.",
    am: "በተመረጠው ምግብ ውስጥ ምንም ዕቃ የለም።"
  },
  copySkippedNotice: {
    en: "{k} duplicate item(s) will be skipped.",
    am: "{k} ተመሳሳይ ዕቃ(ዎች) ስላሉ ይዘለላሉ።"
  },
  copySkippedBadge: { en: "Skipped", am: "ተዘሏል" },
  copyConfirmBtn: { en: "Copy ({m})", am: "ቅዳ ({m})" },
  copySuggestionChip: {
    en: "Same dish on {day} — copy",
    am: "ተመሳሳይ ምግብ በ{day} አለ — ቅዳ"
  },
  copyGroupEmpty: {
    en: "No items in this meal yet.",
    am: "በዚህ ምግብ ውስጥ ዕቃ የለም።"
  },
  copyAddedToast: {
    en: "Copied to draft ({m} added, {k} skipped). Press Save to keep.",
    am: "{m} ዕቃዎች ተቀድተዋል ({k} ተዘለዋል)። ለማስቀመጥ አስቀምጥን ይንኩ።"
  },
  rationAllDayGroupTitle: {
    en: "All Day (Common & General)",
    am: "ለሙሉ ቀን (የጋራ እና ሁሉንም የሚመለከቱ)"
  },
  rationIssueGroupLabel: {
    en: "Issue this group",
    am: "ይህን ቡድን አውጣ"
  },
  rationQuickAll: { en: "All", am: "ሁሉንም" },
  rationQuickBreakfastOnly: { en: "Breakfast only", am: "ቁርስ ብቻ" },
  rationQuickLunchOnly: { en: "Lunch only", am: "ምሳ ብቻ" },
  rationQuickDinnerOnly: { en: "Dinner only", am: "እራት ብቻ" },
  rationQuickCommonOnly: { en: "Common only", am: "የጋራ ብቻ" },
  rationSelectedItemsLabel: { en: "Selected items", am: "የተመረጡ ዕቃዎች" },
  rationEstimatedCostLabel: { en: "Estimated cost", am: "ግምታዊ ዋጋ" },
  rationDoubleIssueTitle: { en: "Already Issued Today", am: "ዛሬ አስቀድሞ ወጥቷል" },
  rationDoubleIssueWarning: {
    en: "{groups} already issued today. Do you want to issue again?",
    am: "{groups} ዛሬ አስቀድሞ ወጥቷል። እንደገና ማውጣት ይፈልጋሉ?"
  },
  rationHistoryGroupsCol: { en: "Meal / Group", am: "ምግብ / ቡድን" },
  rationFullDayLabel: { en: "Full Day", am: "ሙሉ ቀን" },
  rationMixedLabel: { en: "Mixed", am: "የተቀላቀለ" },
  rationNoGroupSelected: {
    en: "Select at least one group to issue.",
    am: "ለማውጣት ቢያንስ አንድ ቡድን ይምረጡ።"
  },
  de_continueCreditBtn: {
    en: "Continue remaining on credit",
    am: "ቀሪውን በዱቤ ቀጥል"
  },
  de_continueCreditConfirm: {
    en: "Continue on credit",
    am: "በዱቤ ቀጥል"
  },
  de_continueCreditExistingPeriod: {
    en: "Existing period",
    am: "ያለው ጊዜ"
  },
  de_continueCreditStartLabel: {
    en: "Credit start date",
    am: "የዱቤ መጀመሪያ ቀን"
  },
  de_continueCreditEndLabel: {
    en: "Credit end date",
    am: "የዱቤ መጨረሻ ቀን"
  },
  de_continueCreditOverlapError: {
    en: "Overlaps with another record",
    am: "ከሌላ መዝገብ ጋር ይደራረባል"
  },
  de_continueCreditStartAfterSourceError: {
    en: "Start date must be after the existing period's end date.",
    am: "የመጀመሪያ ቀኑ ከነባሩ መዝገብ መጨረሻ ቀን በኋላ መሆን አለበት።"
  },
  de_continueCreditSameMonthError: {
    en: "Both dates must stay inside the same month.",
    am: "ሁለቱም ቀናት በተመሳሳይ ወር ውስጥ መሆን አለባቸው።"
  },
  de_continueCreditInvalidRangeError: {
    en: "Please choose a valid start and end date.",
    am: "እባክዎ ትክክለኛ የመጀመሪያ እና መጨረሻ ቀን ይምረጡ።"
  },
  de_continueCreditPreviewLine: {
    en: "On credit: {days} days × {rate} birr = {amount} birr (up to today)",
    am: "በዱቤ: {days} ቀን × {rate} ብር = {amount} ብር (እስከ ዛሬ)"
  },
  de_continueCreditSuccessToast: {
    en: "{name} continued on credit",
    am: "{name} በዱቤ ቀጥሏል"
  },
  de_continueCreditUndoBlocked: {
    en: "Cannot undo: the new record was already changed or removed.",
    am: "መመለስ አልተቻለም፤ አዲሱ መዝገብ ተቀይሯል ወይም ተወግዷል።"
  },
  de_bulkCreditBtn: {
    en: "Continue all on credit ({n})",
    am: "ሁሉንም በዱቤ ቀጥል ({n})"
  },
  de_bulkCreditSheetTitle: {
    en: "Bulk Continue on Credit",
    am: "ሁሉንም በዱቤ ቀጥል"
  },
  de_bulkCreditStartRuleLabel: {
    en: "Start date rule",
    am: "የመጀመሪያ ቀን ደንብ"
  },
  de_bulkCreditStartRuleValue: {
    en: "Day after each paid period",
    am: "ከተከፈለው ጊዜ በኋላ ባለው ቀን"
  },
  de_bulkCreditEndRuleLabel: {
    en: "End date",
    am: "የመጨረሻ ቀን"
  },
  de_bulkCreditEndMonthEnd: {
    en: "End of month",
    am: "የወሩ መጨረሻ"
  },
  de_bulkCreditEndCustomDay: {
    en: "Chosen day",
    am: "የተመረጠ ቀን"
  },
  de_bulkCreditSelectAll: { en: "Select all", am: "ሁሉንም ምረጥ" },
  de_bulkCreditSelectNone: { en: "Select none", am: "ምንም አትምረጥ" },
  de_bulkCreditSummary: {
    en: "{m} people will continue on credit",
    am: "{m} ሰዎች በዱቤ ይቀጥላሉ"
  },
  de_bulkCreditMutedNote: {
    en: "Credit accumulates daily automatically; it is not added to main money.",
    am: "ዱቤው በየቀኑ በራሱ ይጨምራል፤ ወደ ዋናው ገንዘብ አይገባም።"
  },
  de_bulkCreditNoFilterWarning: {
    en: "No filter active; all {n} eligible records of this month will be included.",
    am: "ምንም ማጣሪያ የለም፤ ለዚህ ወር ብቁ የሆኑ ሁሉም {n} መዝገቦች ይካተታሉ።"
  },
  de_bulkCreditApplyBtn: { en: "Apply ({m})", am: "ተግብር ({m})" },
  de_bulkCreditConfirmTitle: {
    en: "Confirm Bulk Credit Continuation",
    am: "በዱቤ መቀጠልን አረጋግጥ"
  },
  de_bulkCreditConfirmBody: {
    en: "{m} new credit record(s) will be created. Source records will not be changed.",
    am: "{m} አዲስ የዱቤ መዝገቦች ይፈጠራሉ። ነባር መዝገቦች አይቀየሩም።"
  },
  de_bulkCreditToast: {
    en: "{m} people continued on credit",
    am: "{m} ሰዎች በዱቤ ቀጥለዋል"
  },
  de_bulkCreditUndoSkipped: {
    en: "{k} record(s) were skipped because their amount changed.",
    am: "{k} መዝገቦች መጠናቸው ስለተቀየረ አልተመለሱም።"
  },
  de_bulkCreditReasonAlreadyCredit: {
    en: "Amount is already 0 (credit)",
    am: "መጠኑ ቀድሞ 0 ነው (ዱቤ)"
  },
  de_bulkCreditReasonEndsMonthEnd: {
    en: "Already ends on last day of month",
    am: "ቀድሞ የወሩ መጨረሻ ቀን ላይ ያበቃል"
  },
  de_bulkCreditReasonInvalidDate: {
    en: "Invalid end date",
    am: "ልክ ያልሆነ የመጨረሻ ቀን"
  },
  de_bulkCreditReasonInvalidEndDay: {
    en: "Chosen end day is outside the allowed range",
    am: "የተመረጠው የመጨረሻ ቀን ከተፈቀደው ውጭ ነው"
  },
  de_bulkCreditReasonLaterInBatch: {
    en: "Another later record is selected for this person",
    am: "ለዚህ ሰው ሌላ ቀጣይ መዝገብ ተመርጧል"
  },
  de_startCreditBtn: {
    en: "Start on credit",
    am: "በዱቤ ጀምር"
  },
  de_startCreditPaidPeriodLine: {
    en: "Paid period: {startDate} - {endDate} ({amount} birr)",
    am: "የተከፈለ ጊዜ: {startDate} - {endDate} ({amount} ብር)"
  },
  de_startCreditEndLabel: {
    en: "Credit end date",
    am: "የዱቤ ማብቂያ ቀን"
  },
  de_startCreditDayPlaceholder: {
    en: "Select day",
    am: "ቀን ይምረጡ"
  },
  de_startCreditStartRequiredError: {
    en: "Please select a credit start date.",
    am: "እባክዎ የዱቤ መጀመሪያ ቀን ይምረጡ።"
  },
  de_creditPortionLine: {
    en: "On credit {start} - {end}: {days} days × {rate} birr = {amount} birr",
    am: "በዱቤ {start} - {end}: {days} ቀን × {rate} ብር = {amount} ብር"
  },
  de_creditPortionLineUnknown: {
    en: "On credit {start} - {end}: {days} days (daily rate unknown)",
    am: "በዱቤ {start} - {end}: {days} ቀን (ዕለታዊ ዋጋ አልታወቀም)"
  },
  de_editCreditDatesLink: {
    en: "Edit credit dates",
    am: "የዱቤ ቀኖችን ቀይር"
  },
  de_clearCreditDatesBtn: {
    en: "Clear credit dates",
    am: "የዱቤ ቀኖችን አጥፋ"
  },
  de_creditDatesUpdatedToast: {
    en: "Credit dates updated",
    am: "የዱቤ ቀኖች ተዘምነዋል"
  },
  de_creditDatesClearedToast: {
    en: "Credit dates cleared",
    am: "የዱቤ ቀኖች ተሰርዘዋል"
  },
  de_extendEndDateCheckbox: {
    en: "Extend end date to {creditEnd}",
    am: "ማብቂያ ቀኑን ወደ {creditEnd} አራዝም"
  },
  de_bulkTabEdit: {
    en: "Edit",
    am: "አስተካክል"
  },
  de_bulkCreditCommonStartLabel: {
    en: "Common credit start day",
    am: "የጋራ የዱቤ መጀመሪያ ቀን"
  },
  de_bulkCreditCommonEndLabel: {
    en: "Credit end day",
    am: "የዱቤ ማብቂያ ቀን"
  },
  de_bulkCreditRowStartLabel: {
    en: "Start day",
    am: "መጀመሪያ ቀን"
  },
  de_bulkCreditSelectAllEligible: {
    en: "Select all eligible",
    am: "ብቁዎችን ሁሉ ምረጥ"
  },
  de_bulkCreditClearSelection: {
    en: "Clear selection",
    am: "ምርጫን አጽዳ"
  },
  de_bulkCreditDayInputPlaceholder: {
    en: "Day (1-30)",
    am: "ቀን (1-30)"
  },
  de_bulkCreditReasonNotEnded: {
    en: "Paid period has not ended yet",
    am: "የተከፈለው ጊዜ ገና አላለቀም"
  },
  de_bulkCreditReasonOpenRefund: {
    en: "Person left (open refund)",
    am: "ሰውዬው ወጥቷል (ያልተመለሰ ተመላሽ)"
  },
  de_bulkCreditReasonHasCreditPortion: {
    en: "Already has a credit portion",
    am: "ቀድሞ የዱቤ ጊዜ አለው"
  },
  de_bulkCreditReasonNotPaid: {
    en: "Not a paid record (amount must be > 0)",
    am: "የተከፈለ መዝገብ አይደለም (መጠኑ > 0 መሆን አለበት)"
  },
  de_bulkCreditReasonStartNotAfterEnd: {
    en: "Start date must be after the paid end date",
    am: "የመጀመሪያ ቀኑ ከተከፈለው ማብቂያ ቀን በኋላ መሆን አለበት"
  },
  de_bulkCreditReasonStartRequired: {
    en: "Choose a credit start day",
    am: "የዱቤ መጀመሪያ ቀን ይምረጡ"
  },
  de_bulkCreditReasonOverlap: {
    en: "Overlaps with another record",
    am: "ከሌላ መዝገብ ጋር ይደራረባል"
  },
  de_bulkCreditStartUpdatedToast: {
    en: "{m} people started on credit",
    am: "{m} ሰዎች በዱቤ ጀምረዋል"
  },
  de_bulkCreditStartUndoSkipped: {
    en: "{k} record(s) were skipped because their credit dates changed.",
    am: "{k} መዝገቦች የዱቤ ቀኖቻቸው ስለተቀየሩ አልተመለሱም።"
  },
  vf_creditPortionCardLine: {
    en: "On credit ({start} - {end}): {days} days × {rate} = {amount} birr",
    am: "በዱቤ ({start} - {end}): {days} ቀን × {rate} = {amount} ብር"
  },
  vf_creditPortionCardUnknown: {
    en: "On credit ({start} - {end}): daily rate unknown",
    am: "በዱቤ ({start} - {end}): ዕለታዊ ዋጋ አልታወቀም"
  }
};

type LanguageContextType = {
  language: Language;
  toggleLanguage: () => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<PropsWithChildren<{}>> = ({ children }) => {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('arms_lang');
      return saved === 'en' || saved === 'am' ? saved : 'am';
    } catch {
      return 'am';
    }
  });

  const toggleLanguage = () => {
    const newLang = language === 'en' ? 'am' : 'en';
    setLanguage(newLang);
    localStorage.setItem('arms_lang', newLang);
  };

  const t = (key: string) => {
    if (!dictionary[key]) return key;
    return dictionary[key][language] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
