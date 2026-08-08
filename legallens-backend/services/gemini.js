const axios = require('axios');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

async function analyzeDocument(text, fileName) {
  try {
    const prompt = `You are a legal document analysis AI. Analyze the following legal document and provide a structured analysis.

Document Name: ${fileName}
Document Content:
${text.substring(0, 15000)}

Please provide a JSON response with this exact structure:
{
  "summary": "Brief executive summary of the document (2-3 sentences)",
  "keyTerms": [
    { "term": "Term name", "definition": "Clear definition", "importance": "high/medium/low" }
  ],
  "risks": [
    { "risk": "Risk description", "severity": "high/medium/low", "mitigation": "How to mitigate" }
  ],
  "compliance": [
    { "requirement": "Compliance requirement", "status": "compliant/non-compliant/partial", "details": "Explanation" }
  ],
  "recommendations": [
    { "recommendation": "Action item", "priority": "high/medium/low" }
  ],
  "overallScore": 75,
  "riskLevel": "medium"
}

Return ONLY valid JSON. No markdown formatting, no code blocks.`;

    const response = await axios.post(
      `${GEMINI_URL}?key=${GEMINI_API_KEY}`,
      {
        contents: [{
          parts: [{ text: prompt }]
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4000
        }
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const generatedText = response.data.candidates[0].content.parts[0].text;
    
    // Extract JSON from response
    let jsonStr = generatedText;
    if (generatedText.includes('```json')) {
      jsonStr = generatedText.split('```json')[1].split('```')[0].trim();
    } else if (generatedText.includes('```')) {
      jsonStr = generatedText.split('```')[1].split('```')[0].trim();
    }
    
    const analysis = JSON.parse(jsonStr);
    return analysis;
  } catch (err) {
    console.error('Gemini API Error:', err.message);
    // Fallback if AI fails
    return {
      summary: `Analysis of ${fileName}: This document contains standard legal provisions. Please review carefully.`,
      keyTerms: [{ term: 'Document', definition: 'Legal document requiring review', importance: 'high' }],
      risks: [{ risk: 'Unable to perform full AI analysis', severity: 'medium', mitigation: 'Manual review recommended' }],
      compliance: [{ requirement: 'General compliance', status: 'partial', details: 'AI analysis incomplete' }],
      recommendations: [{ recommendation: 'Consult a legal professional', priority: 'high' }],
      overallScore: 50,
      riskLevel: 'medium'
    };
  }
}

module.exports = { analyzeDocument };