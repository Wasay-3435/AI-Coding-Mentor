from langchain_core.prompts import ChatPromptTemplate

from backend.app.ai_config import create_gemini_model
from backend.app.models.code import CodeAnalysisResponse


prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """
        You are an expert programming mentor.
        Analyze the provided code and identify programming issues.
        Be precise and educational.
        """
    ),
    (
        "human",
        """
        Language: {language}

        Code:
        {code}
        """
    ),
])


model = create_gemini_model(temperature=0.1, max_tokens=1200)


structured_model = model.with_structured_output(CodeAnalysisResponse)


chain = prompt | structured_model


if __name__ == "__main__":
    result = chain.invoke(
        {
            "language": "python",
            "code": "print(x)",
        }
    )

    print(result)
    print(type(result))
