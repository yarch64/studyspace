from pydantic import BaseModel, Field


class SearchNoteItem(BaseModel):
    id: int
    title: str
    excerpt: str
    author_username: str


class SearchRoomItem(BaseModel):
    id: int
    title: str
    description: str | None
    category: str
    members_count: int


class SearchDiscussionItem(BaseModel):
    id: int
    title: str
    main_question: str
    category: str
    arguments_count: int


class SearchUserItem(BaseModel):
    id: int
    username: str
    bio: str | None


class SearchResponse(BaseModel):
    notes: list[SearchNoteItem] = Field(default_factory=list)
    rooms: list[SearchRoomItem] = Field(default_factory=list)
    discussions: list[SearchDiscussionItem] = Field(default_factory=list)
    users: list[SearchUserItem] = Field(default_factory=list)
