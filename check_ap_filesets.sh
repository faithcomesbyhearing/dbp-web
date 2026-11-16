#!/bin/bash

# This script checks if the DBP API has filesets for Apocrypha books

echo "Checking VIELHG filesets..."
curl -s "http://localhost:3000/api/bibles/VIELHG" | python3 << 'EOF'
import sys, json

try:
    data = json.load(sys.stdin)
    filesets = data.get('filesets', [])
    print(f"\nTotal filesets: {len(filesets)}")
    
    # Group by size
    sizes = {}
    for fs in filesets:
        size = fs.get('size')
        sizes[size] = sizes.get(size, 0) + 1
    
    print(f"Filesets by size:")
    for size in sorted(sizes.keys()):
        print(f"  {size}: {sizes[size]}")
    
    # Check if any include "AP"
    has_ap = any("AP" in fs.get('size', '') for fs in filesets)
    print(f"\nHas AP filesets: {has_ap}")
    
    if not has_ap:
        print("⚠️  PROBLEM: No filesets with 'AP' in size code!")
        print("   AP books (WIS, TOB, etc.) cannot load content")
        
except Exception as e:
    print(f"Error: {e}")
EOF

echo -e "\nChecking ENGWEB filesets..."
curl -s "http://localhost:3000/api/bibles/ENGWEB" | python3 << 'EOF'
import sys, json

try:
    data = json.load(sys.stdin)
    filesets = data.get('filesets', [])
    print(f"Total filesets: {len(filesets)}")
    
    # Group by size
    sizes = {}
    for fs in filesets:
        size = fs.get('size')
        sizes[size] = sizes.get(size, 0) + 1
    
    print(f"Filesets by size:")
    for size in sorted(sizes.keys()):
        print(f"  {size}: {sizes[size]}")
    
    # Check if any include "AP"
    has_ap = any("AP" in fs.get('size', '') for fs in filesets)
    print(f"\nHas AP filesets: {has_ap}")
    
    if not has_ap:
        print("⚠️  PROBLEM: No filesets with 'AP' in size code!")
        
except Exception as e:
    print(f"Error: {e}")
EOF
