"""Framework adapters shared by HTTP applications and domain controllers."""

import functools
import inspect
from collections.abc import Callable
from typing import Any

from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination

from .permissions import HasScopedCapability, scoped_permission


class DefaultApiPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 200


def validate_payload(
    serializer_cls: type,
    *,
    partial: bool = False,
    pass_serializer: bool = False,
    data_getter: Callable[..., Any] | None = None,
    merge_data: Callable[..., dict[str, Any]] | None = None,
) -> Callable:
    """Validate request data and pass validated input to a controller action."""

    def decorator(view_func: Callable) -> Callable:
        sig = inspect.signature(view_func)
        accepts_payload = "payload" in sig.parameters
        accepts_serializer = "serializer" in sig.parameters or pass_serializer

        @functools.wraps(view_func)
        def wrapper(self, request, *args, **kwargs):
            context = (
                self.get_serializer_context() if hasattr(self, "get_serializer_context") else {}
            )
            is_partial = partial or getattr(request, "method", "").upper() == "PATCH"
            if data_getter is not None:
                data = data_getter(self, request, *args, **kwargs)
            else:
                data = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
                if merge_data is not None:
                    data.update(merge_data(self, request, *args, **kwargs))
            serializer = serializer_cls(data=data, context=context, partial=is_partial)
            serializer.is_valid(raise_exception=True)
            if accepts_payload:
                kwargs["payload"] = serializer.validated_data
            if accepts_serializer:
                kwargs["serializer"] = serializer
            return view_func(self, request, *args, **kwargs)

        return wrapper

    return decorator


def _install_action_permissions(cls: type) -> None:
    if not hasattr(cls, "get_permissions") or getattr(cls, "_action_permissions_installed", False):
        return
    original_get_permissions = cls.get_permissions

    def get_permissions(self):
        action_name = getattr(self, "action", None)
        if not action_name:
            action_name = getattr(getattr(self, "request", None), "method", "").lower()
        handler = getattr(type(self), action_name, None) if action_name else None
        route_classes = getattr(handler, "_route_permission_classes", None) if handler else None
        if route_classes is not None:
            return [permission() for permission in route_classes]
        return original_get_permissions(self)

    cls.get_permissions = get_permissions
    cls._action_permissions_installed = True


def controller(prefix: str, *, basename: str | None = None) -> Callable[[type], type]:
    """Mark a viewset for registration by the API application."""

    def decorate(cls: type) -> type:
        _install_action_permissions(cls)
        registrations = list(getattr(cls, "_controller_registrations", ()))
        registrations.append((prefix, basename))
        cls._controller_registrations = tuple(registrations)
        return cls

    return decorate


def _normalize_route(path_suffix: str = "", *, detail: bool = False) -> tuple[str, bool]:
    path = path_suffix.strip("/") if path_suffix else ""
    for token in (":id", "{id}", ":pk", "{pk}"):
        if path == token:
            return "", True
        if path.startswith(f"{token}/"):
            return path[len(token) + 1 :], True
    return path, detail


def route(
    method: str,
    path_suffix: str = "",
    *,
    detail: bool = False,
    permission_classes: list[type] | tuple[type, ...] | None = None,
    **action_kwargs: Any,
) -> Callable:
    clean_path, is_detail = _normalize_route(path_suffix, detail=detail)

    def decorate(func: Callable) -> Callable:
        func._http_route = {"method": method.lower(), "path": clean_path, "detail": is_detail}
        if permission_classes is not None:
            func._route_permission_classes = tuple(permission_classes)
            action_kwargs["permission_classes"] = list(permission_classes)
        if clean_path:
            return action(
                detail=is_detail,
                methods=[method.lower()],
                url_path=clean_path,
                **action_kwargs,
            )(func)
        return func

    return decorate


def get(path_suffix: str = "", *, detail: bool = False, **kwargs: Any) -> Callable:
    return route("get", path_suffix, detail=detail, **kwargs)


def post(path_suffix: str = "", *, detail: bool = False, **kwargs: Any) -> Callable:
    return route("post", path_suffix, detail=detail, **kwargs)


def put(path_suffix: str = "", *, detail: bool = False, **kwargs: Any) -> Callable:
    return route("put", path_suffix, detail=detail, **kwargs)


def patch(path_suffix: str = "", *, detail: bool = False, **kwargs: Any) -> Callable:
    return route("patch", path_suffix, detail=detail, **kwargs)


def delete(path_suffix: str = "", *, detail: bool = False, **kwargs: Any) -> Callable:
    return route("delete", path_suffix, detail=detail, **kwargs)


__all__ = [
    "DefaultApiPagination",
    "HasScopedCapability",
    "controller",
    "delete",
    "get",
    "patch",
    "post",
    "put",
    "route",
    "scoped_permission",
    "validate_payload",
]
