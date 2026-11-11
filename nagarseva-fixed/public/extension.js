(function () {
  const translations = {
    en: {
      languageLabel: "Language / மொழி",
      descriptionTitle: "Describe the complaint",
      descriptionHint: "Type in English or Tamil. Automatic translation is not provided.",
      descriptionPlaceholder: "Example: Garbage has overflowed near the bus stop",
      analyzeButton: "Analyze Complaint",
      analyzing: "Analyzing…",
      analysisRequired: "Enter a description to analyze.",
      analysisFailure: "Could not analyze this complaint. Please try again.",
      possibleCause: "Possible cause",
      recommendedAction: "Recommended action",
      suggestedPriority: "Suggested priority",
      ruleBasedNotice: "Rule-based suggestion only. This is a possible cause, not a confirmed finding.",
      assistantTitle: "Complaint Status & Help Assistant",
      assistantHint: "Ask for help or enter a complaint ID to check its real status.",
      assistantPlaceholder: "Ask for help or paste a complaint ID",
      assistantAsk: "Ask / Check status",
      assistantListen: "Ask by voice",
      assistantReadReply: "Read reply aloud",
      assistantHelp: "To report an issue, choose a type, set its location, and describe it. To check status, ask \"What is the status of my complaint?\" or enter your complaint ID.",
      assistantNeedId: "Enter or say the complaint ID. You can find it in the submission confirmation or complaint history.",
      assistantNoComplaints: "You have not submitted any complaints with this mobile number yet.",
      assistantYourLatest: "Your latest complaints:",
      invalidMobile: "Enter a valid 10-digit mobile number.",
      selectProblemAndLocation: "Select a problem type and location.",
      assistantNotFound: "No complaint with that ID was found. Check the ID and try again.",
      assistantStatus: "Current complaint status",
      assistantFailure: "Could not reach the complaint service. Please try again.",
      speechUnsupported: "Speech recognition is not available in this browser. Type your request instead.",
      micUnavailable: "Microphone access was denied or is unavailable. Type your request instead.",
      listening: "Listening…",
      voiceAdded: "Voice text added to the complaint description.",
      complaintId: "Complaint ID",
      statusPending: "Pending",
      statusInProgress: "In progress",
      statusResolved: "Resolved",
      priorityHigh: "High",
      priorityMedium: "Medium",
      priorityLow: "Low",
      historyLoading: "Loading complaint history…",
      historyEmpty: "No complaints found for this mobile number.",
      historyError: "Could not load complaint history.",
      locationError: "Could not get your location. Select a point on the map.",
      submissionError: "Could not submit the complaint. Please try again.",
      submitted: "Complaint submitted.",
      evidenceScore: "Evidence score",
      nearbyReports: "reports nearby",
      categoryMismatch: "Citizen selected a different type than the description suggests.",
      sessionExpired: "Session expired. Please log in again.",
      noComplaints: "No complaints found",
    },
    ta: {
      languageLabel: "மொழி / Language",
      descriptionTitle: "புகாரை விவரிக்கவும்",
      descriptionHint: "தமிழில் அல்லது ஆங்கிலத்தில் எழுதலாம். தானியங்கி மொழிபெயர்ப்பு இல்லை.",
      descriptionPlaceholder: "உதாரணம்: பேருந்து நிறுத்தம் அருகே குப்பை நிரம்பி உள்ளது",
      analyzeButton: "புகாரை ஆய்வு செய்",
      analyzing: "ஆய்வு செய்கிறது…",
      analysisRequired: "ஆய்வு செய்ய புகார் விவரத்தை உள்ளிடவும்.",
      analysisFailure: "புகாரை ஆய்வு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
      possibleCause: "சாத்தியமான காரணம்",
      recommendedAction: "பரிந்துரைக்கப்படும் நடவடிக்கை",
      suggestedPriority: "பரிந்துரைக்கப்படும் முன்னுரிமை",
      ruleBasedNotice: "விதி அடிப்படையிலான பரிந்துரை மட்டுமே. இது சாத்தியமான காரணம்; உறுதிப்படுத்தப்பட்ட முடிவு அல்ல.",
      assistantTitle: "புகார் நிலை மற்றும் உதவி",
      assistantHint: "உதவி கேட்கவும் அல்லது உண்மையான நிலையைப் பார்க்க புகார் எண்ணை உள்ளிடவும்.",
      assistantPlaceholder: "உதவி கேட்கவும் அல்லது புகார் எண்ணை ஒட்டவும்",
      assistantAsk: "கேள் / நிலையைப் பார்",
      assistantListen: "குரலில் கேள்",
      assistantReadReply: "பதிலை ஒலியாகக் கேள்",
      assistantHelp: "புகார் அளிக்க வகையைத் தேர்ந்தெடுத்து, இடத்தை அமைத்து, விவரத்தை எழுதவும். நிலையை அறிய \"என் புகாரின் நிலை என்ன?\" என்று கேட்கவும் அல்லது புகார் எண்ணை உள்ளிடவும்.",
      assistantNeedId: "புகார் எண்ணை உள்ளிடவும் அல்லது சொல்லவும். அது சமர்ப்பிப்பு உறுதிப்படுத்தல் அல்லது புகார் வரலாற்றில் இருக்கும்.",
      assistantNoComplaints: "இந்த கைபேசி எண்ணில் இதுவரை புகார்கள் எதுவும் அளிக்கப்படவில்லை.",
      assistantYourLatest: "உங்கள் சமீபத்திய புகார்கள்:",
      invalidMobile: "சரியான 10 இலக்க கைபேசி எண்ணை உள்ளிடவும்.",
      selectProblemAndLocation: "பிரச்சினை வகையையும் இடத்தையும் தேர்ந்தெடுக்கவும்.",
      assistantNotFound: "இந்த எண்ணில் புகார் கிடைக்கவில்லை. எண்ணைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
      assistantStatus: "தற்போதைய புகார் நிலை",
      assistantFailure: "புகார் சேவையை அணுக முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
      speechUnsupported: "இந்த உலாவியில் குரல் அறிதல் கிடைக்கவில்லை. உங்கள் கேள்வியை தட்டச்சு செய்யவும்.",
      micUnavailable: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது அல்லது கிடைக்கவில்லை. உங்கள் கேள்வியை தட்டச்சு செய்யவும்.",
      listening: "கேட்கிறது…",
      voiceAdded: "குரல் உரை புகார் விவரத்தில் சேர்க்கப்பட்டது.",
      complaintId: "புகார் எண்",
      statusPending: "நிலுவையில்",
      statusInProgress: "செயலில்",
      statusResolved: "தீர்க்கப்பட்டது",
      priorityHigh: "அதிகம்",
      priorityMedium: "நடுத்தரம்",
      priorityLow: "குறைவு",
      historyLoading: "புகார் வரலாறு ஏற்றப்படுகிறது…",
      historyEmpty: "இந்த கைபேசி எண்ணுக்கு புகார்கள் இல்லை.",
      historyError: "புகார் வரலாற்றை ஏற்ற முடியவில்லை.",
      locationError: "இடத்தைப் பெற முடியவில்லை. வரைபடத்தில் ஒரு இடத்தைத் தேர்ந்தெடுக்கவும்.",
      submissionError: "புகாரை சமர்ப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
      submitted: "புகார் சமர்ப்பிக்கப்பட்டது.",
      evidenceScore: "ஆதார மதிப்பெண்",
      nearbyReports: "அருகிலுள்ள புகார்கள்",
      categoryMismatch: "விவரம் குறிப்பிடும் வகையை விட குடிமகன் வேறு வகையைத் தேர்ந்தெடுத்துள்ளார்.",
      sessionExpired: "அமர்வு முடிந்தது. மீண்டும் உள்நுழையவும்.",
      noComplaints: "புகார்கள் எதுவும் இல்லை",
    },
  };

  function getLanguage() {
    try {
      return localStorage.getItem("nagarSevaLanguage") === "en" ? "en" : "ta";
    } catch {
      return "ta";
    }
  }

  function setLanguage(language) {
    const nextLanguage = language === "en" ? "en" : "ta";
    try {
      localStorage.setItem("nagarSevaLanguage", nextLanguage);
    } catch {
      // The language selector still works when storage is unavailable.
    }
    document.documentElement.lang = nextLanguage;
    const selector = document.getElementById("languageSelect");
    if (selector) selector.value = nextLanguage;
    window.dispatchEvent(new CustomEvent("nagar-language-change", { detail: nextLanguage }));
  }

  function t(key, language = getLanguage()) {
    return translations[language]?.[key] || translations.en[key] || key;
  }

  window.NagarSevaExtension = { getLanguage, setLanguage, t };

  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.lang = getLanguage();
    const selector = document.getElementById("languageSelect");
    if (selector) {
      selector.value = getLanguage();
      selector.addEventListener("change", () => setLanguage(selector.value));
    }
  });
})();
