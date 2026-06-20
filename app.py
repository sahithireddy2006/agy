import xml.etree.ElementTree as ET
import requests
from flask import Flask, jsonify, render_template
from bs4 import BeautifulSoup

app = Flask(__name__)

def parse_entry_content(content_html):
    """
    Parses the HTML content of a feed entry and splits it into individual updates.
    Many BigQuery release notes have multiple <h3> tags (e.g. Feature, Announcement, Issue)
    within a single <entry>. This helper splits them so they can be filtered, searched,
    and tweeted individually.
    """
    if not content_html:
        return []
        
    soup = BeautifulSoup(content_html, 'html.parser')
    
    # Process all links to ensure they open in a new tab and have proper styling
    for a in soup.find_all('a'):
        a['target'] = '_blank'
        a['rel'] = 'noopener noreferrer'
        # Add class for frontend styling
        existing_classes = a.get('class', [])
        if isinstance(existing_classes, str):
            existing_classes = [existing_classes]
        a['class'] = existing_classes + ['release-link']

    items = []
    current_type = None
    current_content = []

    # Iterate through children to split by <h3>
    for child in soup.children:
        # Ignore empty whitespace strings
        if isinstance(child, str) and not child.strip():
            continue
            
        if child.name == 'h3':
            # Save the previous update item if we find a new h3 header
            if current_type and current_content:
                items.append({
                    "type": current_type,
                    "description": "".join(str(c) for c in current_content).strip()
                })
                current_content = []
            current_type = child.get_text().strip()
        else:
            if current_type is None:
                # If there's content before any h3, default to "General"
                current_type = "General"
            current_content.append(child)
            
    # Append the final item
    if current_type and current_content:
        items.append({
            "type": current_type,
            "description": "".join(str(c) for c in current_content).strip()
        })

    # If no items were parsed (e.g., no structure, just plain text), return a single General item
    if not items and content_html.strip():
        items.append({
            "type": "General",
            "description": content_html.strip()
        })
        
    return items

def fetch_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
    }
    
    response = requests.get(url, headers=headers, timeout=15)
    response.raise_for_status()
    
    # Parse the Atom XML
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    for entry_elem in root.findall('atom:entry', ns):
        # The date of the update is stored in the entry title
        date_str = entry_elem.find('atom:title', ns).text
        updated_str = entry_elem.find('atom:updated', ns).text
        
        # Link to specific release note section
        link_elem = entry_elem.find("atom:link[@rel='alternate']", ns)
        link = link_elem.attrib['href'] if link_elem is not None else ""
        
        # HTML Content
        content_elem = entry_elem.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        # Parse into separate items
        parsed_items = parse_entry_content(content_html)
        
        # Format the entry
        entries.append({
            "date": date_str,
            "updated": updated_str,
            "link": link,
            "items": parsed_items
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        data = fetch_release_notes()
        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
