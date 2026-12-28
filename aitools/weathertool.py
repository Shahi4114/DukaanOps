import os
import httpx
from pathlib import Path
from dotenv import dotenv_values, load_dotenv

# .parent is 'aitools/', .parent.parent is your root 'quickops-ai/' folder
env_path = Path(__file__).resolve().parent.parent / ".env"

load_dotenv(dotenv_path=env_path, override=True)

WEATHER_BASE_URL = "https://api.weatherapi.com/v1/current.json"

async def get_current_weather(
    location: str,
    unit: str = "celsius",
    include_aqi: bool = False,
) -> dict | str:
    """
    Fetches live current weather for a city, postal code, or coordinates.

    Tool & Response Rules:
    - Set `include_aqi=True` ONLY if the user specifically asks about air quality, pollution, or AQI; otherwise keep `include_aqi=False`.
    - Set `unit="fahrenheit"` ONLY if the user asks for Fahrenheit or specifies a US city without units; otherwise use `"celsius"`.
    - Response length: If the user simply asks for the current weather (e.g., "What's the weather in Dubai?"), reply concisely with ONLY the temperature and sky condition. 
        Only share extra metrics (feels-like, humidity, wind, AQI) or practical advice when the user explicitly asks for more details.

    Args:
        location (str): City name (e.g., 'Dubai', 'London'), postal code, or 'lat,lon'.
        unit (str): Temperature unit ('celsius' or 'fahrenheit').
        include_aqi (bool): Whether to fetch air quality index data.
    """
    print(f"🌤️ TOOL CALLED -> get_current_weather(location='{location}', unit='{unit}', include_aqi={include_aqi})")

    api_key = os.getenv("WEATHER_API_KEY")
    if not api_key:
        print("❌ ERROR: WEATHER_API_KEY is missing!")
        return "Error: WEATHER_API_KEY is missing from environment variables."

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                WEATHER_BASE_URL,
                params={
                    "key": api_key,
                    "q": location,
                    "aqi": "yes" if include_aqi else "no",
                },
            )

            if response.status_code == 400 and "," in location:
                broader_location = location.split(",", 1)[1].strip()
                print(f"⚠️ Retrying WeatherAPI with broader location: '{broader_location}'")
                response = await client.get(
                    WEATHER_BASE_URL,
                    params={
                        "key": api_key,
                        "q": broader_location,
                        "aqi": "yes" if include_aqi else "no",
                    },
                )

            response.raise_for_status()
            data = response.json()

        loc = data["location"]
        curr = data["current"]
        use_f = unit.lower().startswith("f")

        result = {
            "requested_location": location,
            "matched_station": f"{loc['name']}, {loc['region']}, {loc['country']}",
            "local_time": loc["localtime"],
            "condition": curr["condition"]["text"],
            "temperature": f"{curr['temp_f']}°F" if use_f else f"{curr['temp_c']}°C",
            "feels_like": f"{curr['feelslike_f']}°F" if use_f else f"{curr['feelslike_c']}°C",
            "humidity": f"{curr['humidity']}%",
            "wind": f"{curr['wind_mph']} mph ({curr['wind_dir']})" if use_f else f"{curr['wind_kph']} kph ({curr['wind_dir']})",
        }

        if include_aqi and "air_quality" in curr:
            result["air_quality"] = curr["air_quality"]

        print("✅ Weather fetched:", result["temperature"], result["condition"])
        return result

    except httpx.HTTPStatusError as e:
        print(f"❌ WeatherAPI HTTP {e.response.status_code}: {e.response.text}")
        return f"WeatherAPI HTTP error ({e.response.status_code}): {e.response.text}"
    except Exception as e:
        print(f"❌ WeatherAPI Exception: {type(e).__name__}: {e}")
        return f"Error fetching weather for '{location}': {e}"
