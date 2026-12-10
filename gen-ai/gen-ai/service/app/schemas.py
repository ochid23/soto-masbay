from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr, field_validator


class ErrorDetail(BaseModel):
    code: str = Field(..., examples=["VALIDATION_ERROR"])
    message: str = Field(..., examples=["Teks ulasan tidak boleh kosong."])


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: str = Field(..., examples=["ok"])
    model_loaded: bool = Field(..., examples=[True])
    model: str | None = Field(default=None, examples=["LinearSVC"])


class PredictRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"text": "Sotonya enak banget, kuah segar, pelayanan ramah!"}]}
    )

    text: StrictStr = Field(..., description="Teks ulasan pelanggan (string, 1..1000 karakter).")

    @field_validator("text")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Teks ulasan tidak boleh kosong.")
        return v


class PredictBatchRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"texts": ["Sotonya enak banget!", "Kuahnya hambar dan pelayanan lama"]}]}
    )

    texts: list[StrictStr] = Field(..., min_length=1, description="Daftar teks ulasan (1..200 item per permintaan).")


class Prediction(BaseModel):
    label: str = Field(..., examples=["positif"])
    confidence: float = Field(..., description="Skor relatif 0..1 (bukan probabilitas terkalibrasi).", examples=[0.8123])
    scores: dict[str, float] = Field(..., examples=[{"negatif": 0.1877, "positif": 0.8123}])


class PredictResponse(BaseModel):
    data: Prediction
    model: str = Field(..., examples=["LinearSVC"])


class PredictBatchResponse(BaseModel):
    data: list[Prediction]
    model: str = Field(..., examples=["LinearSVC"])


class ChatTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$", description="Peran pesan: 'user' atau 'assistant'.")
    content: StrictStr = Field(..., description="Isi pesan sebelumnya.")


class ChatRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"message": "Menu apa yang paling laris bulan Oktober?", "history": []}
            ]
        }
    )

    message: StrictStr = Field(..., description="Pertanyaan owner seputar data penjualan Soto MasBay (1..500 karakter).")
    history: list[ChatTurn] = Field(
        default_factory=list,
        max_length=10,
        description="Riwayat percakapan opsional (maksimal 10 giliran).",
    )


class ChatResponse(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "answer": "Di Oktober 2026, menu terlaris adalah Soto Ayam Nasi (1.084 porsi, total Rp10.840.000). Catatan: data ini masih data dummy tim.",
                    "tools_used": ["get_top_menu"],
                    "off_topic": False,
                }
            ]
        }
    )

    answer: str = Field(..., description="Jawaban asisten bisnis dalam Bahasa Indonesia.")
    tools_used: list[str] = Field(..., description="Daftar tool database yang dipanggil untuk menjawab.")
    off_topic: bool = Field(default=False, description="True jika pertanyaan di luar topik penjualan (tanpa pemanggilan tool).")


class WaitTimeRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"queueLength": 5, "totalItems": 3, "hour": 10, "isWeekend": False}
            ]
        }
    )

    queueLength: StrictInt = Field(..., ge=0, description="Jumlah pesanan yang sedang antre (angka bulat >= 0).")
    totalItems: StrictInt = Field(..., ge=1, description="Total item dalam pesanan (angka bulat >= 1).")
    hour: StrictInt = Field(..., ge=0, le=23, description="Jam pemesanan dalam WIB (0..23).")
    isWeekend: StrictBool = Field(..., description="True jika Sabtu/Minggu, False jika hari kerja.")


class WaitTimeResponse(BaseModel):
    estimatedMinutes: float = Field(..., examples=[9.2])
    modelVersion: str = Field(..., examples=["v1"])
    model: str = Field(..., examples=["Ridge"])
    isDummyModel: bool = Field(default=True)
    note: str | None = Field(default=None)


class RecommendMenuRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "message": "Rekomendasi menu tidak pedas dengan budget 15 ribu",
                    "availableMenuIds": [1, 2, 3, 4, 7, 10, 11, 14],
                    "maxBudget": 15000,
                }
            ]
        }
    )

    message: StrictStr = Field(..., description="Permintaan/preferensi menu pelanggan (1..500 karakter).")
    availableMenuIds: list[int] | None = Field(
        default=None,
        description="Opsional: daftar ID menu angka (1..14) yang sedang tersedia (isAvailable=true).",
    )
    maxBudget: int | None = Field(default=None, ge=1000, description="Opsional: batas budget dalam Rupiah.")


class RecommendedMenuItem(BaseModel):
    id: int
    code: str
    name: str
    category: str
    price: int


class RecommendMenuResponse(BaseModel):
    answer: str
    recommendedItems: list[RecommendedMenuItem]
    totalPrice: int
    fallback: bool = Field(default=False, description="True jika menggunakan rekomendasi cadangan berbasis aturan.")
    offTopic: bool = Field(default=False, description="True jika pertanyaan di luar topik menu Soto MasBay.")
