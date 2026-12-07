from langchain_core.prompts import ChatPromptTemplate

from backend.app.ai_config import create_gemini_model


prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        "You are a helpful programming mentor."
    ),
    (
        "human",
        "Explain this programming concept: {concept}"
    ),
])


model = create_gemini_model(temperature=0.2, max_tokens=700)


chain = prompt | model


if __name__ == "__main__":
    result = chain.invoke({"concept": "Python decorators"})
    print(result.content)
