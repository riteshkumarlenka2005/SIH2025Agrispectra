let map, currentPolygon = null, isDrawing = false, drawingPoints = [], markers = [], mapLayers = {}, currentLayer = 'street';
        let currentLocation = { lat: 20.5937, lng: 78.9629, name: 'India' };

        function initMap() {
            map = L.map('map').setView([currentLocation.lat, currentLocation.lng], 5);
            mapLayers = {
                street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { 
                    attribution: '© OpenStreetMap contributors', maxZoom: 55
                }),
                satellite: L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', { 
                    attribution: '&copy; Google', maxZoom: 55
                }),
                terrain: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { 
                    attribution: '© OpenTopoMap (CC-BY-SA)', maxZoom: 55
                }),
                hybrid: L.layerGroup([
                    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { 
                        attribution: 'Tiles © Esri', maxZoom: 100
                    }),
                    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { 
                        attribution: '© OpenStreetMap contributors', maxZoom: 18, opacity: 0.3 
                    })
                ])
            };
            mapLayers[currentLayer].addTo(map);
            map.on('click', onMapClick);
            document.getElementById("layerInfo").innerText = "Standard street map with roads and labels";
        }

        // ✅ New Location Search Functionality
        // ✅ New Location Search Functionality (Google Geocoding API)
async function searchLocation() {
    const searchInput = document.getElementById('searchInput');
    const searchButton = document.getElementById('searchButtonText');
    const searchResults = document.getElementById('searchResults');
    const query = searchInput.value.trim();

    if (!query) {
        searchResults.innerHTML = '<div class="error-message">Please enter a location to search</div>';
        return;
    }

    searchButton.innerHTML = '<div class="loading"></div>';
    searchResults.innerHTML = 'Searching...';

    try {
        // 🔑 Replace YOUR_API_KEY with your actual Google Cloud API key
        const response = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&region=in&key=AIzaSyCj9vV-H4Q-Sm6SFHChoGkkEe0J-27qw6U
`
        );
        const data = await response.json();

        if (data.status === "OK" && data.results.length > 0) {
            const location = data.results[0];
            const lat = location.geometry.location.lat;
            const lng = location.geometry.location.lng;

            currentLocation = { lat, lng, name: location.formatted_address };

            // Update map view
            map.setView([lat, lng], 13);

            // Add marker for searched location
            L.marker([lat, lng])
                .addTo(map)
                .bindPopup(
                    `<strong>${location.formatted_address}</strong><br>
                     Lat: ${lat.toFixed(6)}<br>
                     Lng: ${lng.toFixed(6)}`
                )
                .openPopup();

            searchResults.innerHTML = `
                <div style="color: #00b894; font-weight: 600;">✅ Location Found</div>
                <div style="margin-top: 5px; font-size: 0.85rem;">${location.formatted_address}</div>
            `;
        } else {
            searchResults.innerHTML = '<div class="error-message">No results found. Try a different search term.</div>';
        }
    } catch (error) {
        searchResults.innerHTML = '<div class="error-message">Search failed. Please try again.</div>';
        console.error(error);
    }

    searchButton.textContent = 'Search';
}

function polygonCentroid(polygonObj) {
    const coords = Object.values(polygonObj);
    const n = coords.length;
    if (n === 0) return null;

    let area = 0, Cx = 0, Cy = 0;

    for (let i = 0; i < n; i++) {
        const [x0, y0] = coords[i];
        const [x1, y1] = coords[(i + 1) % n];

        const cross = x0 * y1 - x1 * y0;
        area += cross;
        Cx += (x0 + x1) * cross;
        Cy += (y0 + y1) * cross;
    }

    area = area / 2;
    Cx = Cx / (6 * area);
    Cy = Cy / (6 * area);

    return [parseFloat(Cx.toFixed(6)), parseFloat(Cy.toFixed(6))];
}





        function getCurrentHourLocal() {
        const now = new Date();

        // Round down to the current hour
        now.setMinutes(0, 0, 0);

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const hour = String(now.getHours()).padStart(2, "0");

        return `${year}-${month}-${day}T${hour}:00`;
        }


        function handleSearchKeyPress(event) {
            if (event.key === 'Enter') {
                searchLocation();
            }
        }

        // ✅ New Soil Moisture Analysis
        async function analyzeMoisture() {
    const moistureInfo = document.getElementById('moistureInfo');
    moistureInfo.innerHTML = '<div style="color: white; text-align: center;"><div class="loading"></div> Fetching soil moisture data...</div>';

    try {
        const landMidpoint= polygonCentroid(drawingPoints);
        console.log(landMidpoint);
        const lat = landMidpoint[0];
        const lon = landMidpoint[1];


        const today = new Date().toISOString().split("T")[0];


        console.log(getCurrentHourLocal());

        

        const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=relative_humidity_2m,soil_moisture_1_to_3cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm&timezone=auto`);
        const data = await response.json();
        console.log(data);
        const dataIndex=data.hourly.time.indexOf(getCurrentHourLocal());

        // Extract current weather
        const temperature = data.current_weather.temperature;
        

        // Extract latest hourly values

        const relativeHumidity = data.hourly.relative_humidity_2m[dataIndex];
        console.log(relativeHumidity);
        const soilSurface = data.hourly.soil_moisture_1_to_3cm[dataIndex]*100;
        console.log("soilsurface",soilSurface);
        const soilRootZone = data.hourly.soil_moisture_9_to_27cm[dataIndex]*100;
        console.log("soilRootZone",soilRootZone);
        const soilDeep = data.hourly.soil_moisture_27_to_81cm[dataIndex]*100;
        console.log("soilDeep",soilDeep);

        displayMoistureInfo({
            temperature,
            surfaceMoisture: soilSurface,
            subsurfaceMoisture: soilRootZone,
            deepSoilMoisture: soilDeep
        });

    } catch (error) {
        moistureInfo.innerHTML = '<div style="color: red; text-align: center;">Failed to fetch soil moisture data. Please try again.</div>';
        console.error(error);
    }
}


        
        

        function displayMoistureInfo(data) {
    const moistureInfo = document.getElementById('moistureInfo');
    const moistureColor = data.surfaceMoisture < 25 ? '#ff6b6b' : 
                          data.surfaceMoisture < 50 ? '#fdcb6e' : 
                          data.surfaceMoisture < 70 ? '#00b894' : '#74b9ff';

    moistureInfo.innerHTML = `
        <div class="moisture-info">
            <div class="moisture-level">
                <span style=" font-weight: 600; min-width: 80px;">Surface:</span>
                <div class="moisture-bar">
                    <div class="moisture-fill" style="width: ${data.surfaceMoisture}%; background: ${moistureColor}"></div>
                </div>
                <span style=" font-weight: 600; min-width: 40px;">${data.surfaceMoisture}%</span>
            </div>
            <div class="moisture-level">
                <span style=" font-weight: 600; min-width: 80px;">Root Zone:</span>
                <div class="moisture-bar">
                    <div class="moisture-fill" style="width: ${data.subsurfaceMoisture}%; background: ${moistureColor};"></div>
                </div>
                <span style=" font-weight: 600; min-width: 40px;">${data.subsurfaceMoisture}%</span>
            </div>
            <div class="moisture-level">
                <span style=" font-weight: 600; min-width: 80px;">Deep Soil:</span>
                <div class="moisture-bar">
                    <div class="moisture-fill" style="width: ${data.deepSoilMoisture}%; background: ${moistureColor};"></div>
                </div>
                <span style=" font-weight: 600; min-width: 40px;">${data.deepSoilMoisture}%</span>
            </div>
            <div class="moisture-text">
                <strong>Temperature:</strong> ${data.temperature}°C
            </div>
        </div>
    `;
}


        function changeMapLayer() {
            const selector = document.getElementById('layerSelector');
            const selectedLayer = selector.value;
            const layerInfo = document.getElementById('layerInfo');
            const descriptions = {
                street: 'Standard street map with roads and labels',
                satellite: 'High-resolution satellite imagery',
                terrain: 'Topographic map with elevation data',
                hybrid: 'Satellite imagery with road overlays'
            };
            
            if (mapLayers[currentLayer]) {
                map.removeLayer(mapLayers[currentLayer]);
            }
            currentLayer = selectedLayer;
            mapLayers[currentLayer].addTo(map);
            layerInfo.innerText = descriptions[selectedLayer];
            updateModeIndicator();
        }

        function onMapClick(e) {
            if (!isDrawing) return;
            
            const latlng = e.latlng;
            drawingPoints.push([latlng.lat, latlng.lng]);
            
            const marker = L.circleMarker([latlng.lat, latlng.lng], {
                radius: 6,
                fillColor: '#ff6b6b',
                color: '#fff',
                weight: 2,
                opacity: 1,
                fillOpacity: 0.8
            }).addTo(map);
            markers.push(marker);
            
            if (drawingPoints.length > 1) {
                L.polyline(drawingPoints, {
                    color: '#74b9ff',
                    weight: 3,
                    opacity: 0.7,
                    dashArray: '5, 5'
                }).addTo(map);
            }
            
            updateCoordinatesDisplay();
            updateModeIndicator();
        }

        function startDrawing() {
            clearMap();
            isDrawing = true;
            drawingPoints = [];
            updateModeIndicator();
            map.getContainer().style.cursor = 'crosshair';
        }

        function finishDrawing() {
            if (drawingPoints.length < 3) {
                alert('At least 3 points are needed to create a polygon!');
                return;
            }
            
            isDrawing = false;
            map.getContainer().style.cursor = '';
            
            // Remove temporary drawing lines
            map.eachLayer(layer => {
                if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) {
                    map.removeLayer(layer);
                }
            });
            
            // Create final polygon
            currentPolygon = L.polygon(drawingPoints, {
                color: '#00b894',
                weight: 3,
                opacity: 1,
                fillColor: '#00b894',
                fillOpacity: 0.2
            }).addTo(map);
            
            map.fitBounds(currentPolygon.getBounds(), { padding: [20, 20] });
            updateCoordinatesDisplay();
            updateLandStats();
            updateModeIndicator();
        }

        function clearMap() {
            map.eachLayer(layer => {
                if (layer instanceof L.Polygon || layer instanceof L.Polyline || layer instanceof L.CircleMarker) {
                    map.removeLayer(layer);
                }
            });
            
            currentPolygon = null;
            drawingPoints = [];
            markers.forEach(marker => map.removeLayer(marker));
            markers = [];
            isDrawing = false;
            map.getContainer().style.cursor = '';
            
            updateCoordinatesDisplay();
            updateLandStats();
            updateModeIndicator();
        }

        function updateCoordinatesDisplay() {
            const display = document.getElementById('coordinatesDisplay');
            
            if (drawingPoints.length === 0) {
                display.innerHTML = `
                    <div style="color: rgba(255,255,255,0.6); text-align: center; padding: 20px;">
                        Draw a polygon to see vertex coordinates
                    </div>
                `;
                return;
            }
            
            display.innerHTML = drawingPoints.map((point, index) => `
                <div class="vertex-item">
                    <div class="vertex-label">Vertex ${index + 1}</div>
                    <div class="coordinate-text">
                        Lat: ${point[0].toFixed(6)}<br>
                        Lng: ${point[1].toFixed(6)}
                    </div>
                </div>
            `).join('');
        }

        function updateLandStats() {
            const stats = document.getElementById('landStats');
            
            if (!currentPolygon) {
                stats.innerHTML = `
                    <strong>Vertices:</strong> 0<br>
                    <strong>Area:</strong> 0 sq meters<br>
                    <strong>Perimeter:</strong> 0 meters
                `;
                return;
            }
            
            // Calculate perimeter
            let perimeter = 0;
            for (let i = 0; i < drawingPoints.length; i++) {
                const currentPoint = L.latLng(drawingPoints[i]);
                const nextPoint = L.latLng(drawingPoints[(i + 1) % drawingPoints.length]);
                perimeter += currentPoint.distanceTo(nextPoint);
            }
            
            // Calculate area using geodesic calculation
            const area = L.GeometryUtil ? L.GeometryUtil.geodesicArea(currentPolygon.getLatLngs()[0]) : 0;
            
            stats.innerHTML = `
                <strong>Vertices:</strong> ${drawingPoints.length}<br>
                <strong>Area:</strong> ${area.toFixed(2)} sq meters<br>
                <strong>Perimeter:</strong> ${perimeter.toFixed(2)} meters
            `;
        }

        function updateModeIndicator() {
            const indicator = document.getElementById('modeIndicator');
            const modeNames = {
                street: 'Street View',
                satellite: 'Satellite View',
                terrain: 'Terrain View',
                hybrid: 'Hybrid View'
            };
            
            if (isDrawing) {
                indicator.textContent = `Drawing Mode (${drawingPoints.length} points)`;
                indicator.className = 'mode-indicator drawing';
            } else if (currentPolygon) {
                indicator.textContent = `${modeNames[currentLayer]} - Polygon Complete`;
                indicator.className = 'mode-indicator editing';
            } else {
                indicator.textContent = `${modeNames[currentLayer]} Mode`;
                indicator.className = 'mode-indicator';
            }
        }

        // Geodesic area calculation utility
        L.GeometryUtil = {
            geodesicArea: function(latLngs) {
                let area = 0.0;
                
                if (latLngs.length > 2) {
                    for (let i = 0; i < latLngs.length; i++) {
                        const p1 = latLngs[i];
                        const p2 = latLngs[(i + 1) % latLngs.length];
                        area += (p2.lng - p1.lng) * (2 + Math.sin(p1.lat * Math.PI/180) + Math.sin(p2.lat * Math.PI/180));
                    }
                    area = area * 6378137 * 6378137 / 2.0;
                }
                
                return Math.abs(area);
            }
        };

        // Initialize the application
        document.addEventListener('DOMContentLoaded', function() {
            initMap();
        });


