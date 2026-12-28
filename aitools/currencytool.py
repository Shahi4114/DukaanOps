import httpx

FRANKFURTER_BASE_URL = "https://api.frankfurter.dev/v2"

async def convert_currency(
    base: str,
    quote: str,
    amount: float = 1.0,
    date: str | None = None,
    providers: str | None = None,
) -> dict | str:
    """
    Converts an amount between two currencies or fetches the latest/historical exchange rate via Frankfurter v2.

    Tool & Response Rules:
    - Always pass 3-letter ISO currency codes in uppercase (e.g., 'AED', 'USD', 'EUR', 'INR', 'GBP').
    - If the user asks for a simple rate or conversion (e.g., "100 AED to USD"), reply concisely with ONLY the converted amount, the rate, and the rate date.
    - Only mention data providers, historical methodology, or multi-currency comparisons if the user explicitly asks for them.
    - Set `date` (YYYY-MM-DD) ONLY when the user asks for a historical or past date; leave `None` for latest rates.

    Args:
        base (str): Source currency code (e.g., 'AED', 'EUR', 'USD').
        quote (str): Target currency code or comma-separated codes (e.g., 'USD' or 'USD,EUR,INR').
        amount (float): Amount in the base currency to convert. Defaults to 1.0.
        date (str | None): Optional historical date in 'YYYY-MM-DD' format. Defaults to None (latest).
        providers (str | None): Optional provider filter (e.g., 'ECB', 'FED'). Defaults to None (blended).
    """
    base_clean = base.strip().upper()
    quotes_list = [q.strip().upper() for q in quote.split(",") if q.strip()]

    print(f"💱 TOOL CALLED -> convert_currency(amount={amount}, base='{base_clean}', quote='{quote}', date={date})")

    params: dict[str, str] = {}
    if date:
        params["date"] = date
    if providers:
        params["providers"] = providers

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # Single currency pair -> use fast /rate/{base}/{quote} endpoint
            if len(quotes_list) == 1:
                target = quotes_list[0]
                response = await client.get(
                    f"{FRANKFURTER_BASE_URL}/rate/{base_clean}/{target}",
                    params=params,
                )
                response.raise_for_status()
                data = response.json()

                rate = float(data["rate"])
                converted = round(amount * rate, 4)
                return {
                    "date": data["date"],
                    "base": data["base"],
                    "quote": data["quote"],
                    "rate": rate,
                    "amount": amount,
                    "converted_amount": converted,
                }

            # Multiple target currencies -> use /rates?base=...&quotes=...
            params["base"] = base_clean
            params["quotes"] = ",".join(quotes_list)
            response = await client.get(
                f"{FRANKFURTER_BASE_URL}/rates",
                params=params,
            )
            response.raise_for_status()
            rows = response.json()

            conversions = [
                {
                    "date": row["date"],
                    "base": row["base"],
                    "quote": row["quote"],
                    "rate": float(row["rate"]),
                    "amount": amount,
                    "converted_amount": round(amount * float(row["rate"]), 4),
                }
                for row in rows
            ]
            return {"conversions": conversions}

    except httpx.HTTPStatusError as e:
        return f"Frankfurter API error ({e.response.status_code}): {e.response.text}"
    except Exception as e:
        return f"Error fetching exchange rate: {e}"
