from dotenv import load_dotenv
import os
from google import genai

load_dotenv(override=True)

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError("GEMINI_API_KEY is missing")

client = genai.Client(api_key=api_key)

try:
    response = client.models.generate_content(
        model="gemini-2.5-flash-image",
        contents="Generate a beautiful cinematic landscape with mountains and sunset.",
    )

    saved = False

    for part in response.parts:
        if part.inline_data is not None:
            image = part.as_image()
            image.save("gemini_test.png")
            print("SUCCESS: Image saved as gemini_test.png")
            saved = True

    if not saved:
        print("No image returned.")
        print(response)

except Exception as error:
    print("GEMINI ERROR:", type(error).__name__)
    print("DETAILS:", str(error))