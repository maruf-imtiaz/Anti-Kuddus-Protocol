// Netlify serverless function — this runs on Netlify's server, never in the browser.
// The OpenRouter API key lives ONLY here, as an environment variable set in the
// Netlify dashboard (Site settings > Environment variables). It is never sent to
// the client, so it cannot be seen via DevTools, "View Source", or the network tab.

function buildPrompt(text, type) {
    var prompts = {
        bullet: 'Summarize the following study material into clear, concise bullet points. Group related points under headings. Focus on key concepts, definitions, and important facts:\n\n',
        brief: 'Write a brief summary (3-5 paragraphs) of the following study material. Cover the main ideas and key takeaways:\n\n',
        detailed: 'Create detailed study notes from the following material. Include:\n- Key concepts and definitions\n- Important facts and figures\n- Relationships between ideas\n- Examples where helpful\nFormat with clear headings and subheadings:\n\n',
        qa: 'Convert the following study material into a Q&A format. Create 8-12 important questions and answers that cover the key concepts. Format as:\n\n**Q: [question]**\nA: [answer]\n\nMaterial:\n\n',
        explain: 'Explain the following study material in simple language that a 12-year-old student can understand. Use everyday examples and analogies. Avoid jargon:\n\n'
    };

    return (prompts[type] || prompts.bullet) + text;
}

exports.handler = async function (event) {
    // CORS + method guard
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 204,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type'
            }
        };
    }

    if (event.httpMethod !== 'POST') {
        return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
    }

    var API_KEY = process.env.OPENROUTER_API_KEY;
    if (!API_KEY) {
        return { statusCode: 500, body: JSON.stringify({ error: 'Server is not configured. Missing API key.' }) };
    }

    var payload;
    try {
        payload = JSON.parse(event.body || '{}');
    } catch (e) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Invalid request body' }) };
    }

    var text = payload.text;
    var type = payload.type;

    if (!text || typeof text !== 'string' || text.trim().length < 20) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Please provide more content for a meaningful summary.' }) };
    }

    var prompt = buildPrompt(text, type);

    try {
        var response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + API_KEY,
                'HTTP-Referer': 'https://anti-kuddus-protocol.netlify.app',
                'X-Title': 'Anti-Kuddus Protocol - AI Study Assistant'
            },
            body: JSON.stringify({
                model: 'meta-llama/llama-3.3-70b-instruct:free',
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.4,
                max_tokens: 2048
            })
        });

        var data = await response.json();

        if (!response.ok) {
            var errorMsg = (data.error && data.error.message) || 'API request failed';
            return {
                statusCode: response.status,
                headers: { 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: errorMsg })
            };
        }

        if (!data.choices || !data.choices[0] || !data.choices[0].message) {
            return {
                statusCode: 502,
                headers: { 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'No response generated. Try with different content.' })
            };
        }

        return {
            statusCode: 200,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ text: data.choices[0].message.content })
        };
    } catch (err) {
        return {
            statusCode: 500,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ error: 'Server error while contacting the AI service.' })
        };
    }
};
