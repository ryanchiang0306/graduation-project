"""Substrate 的錯誤。每種錯誤對應一個 HTTP 狀態碼,由 app.py 轉成回應。"""
from __future__ import annotations


class SubstrateError(Exception):
    status = 500


class BadRequest(SubstrateError):
    status = 400


class Unauthorized(SubstrateError):
    status = 401


class Forbidden(SubstrateError):
    status = 403


class NotFound(SubstrateError):
    status = 404


class Conflict(SubstrateError):
    status = 409
