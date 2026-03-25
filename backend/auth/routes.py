from datetime import datetime

from flask import Blueprint, g, jsonify, make_response, request, session
from flask_restx import Api, Namespace, Resource, abort


"""
    Import functions from services for user management and models for input specifications.
"""
from .models import create_account_model, logging_in_model

from .services import (
    send_password_reset,
    log_in,
    create_account,
    delete_account
)

from database.services_firestore import (
    create_user_data,
    delete_user_data,
    get_user_data,
    update_user_active_role,
)

from firebase.initialize import firestore_db

from utils.decorators import token_required
from utils.formatters import format_dob


"""
    Declare blueprint, api, and namespace for authentication backend endpoints.
"""
auth_bp = Blueprint("auth_bp", __name__)
auth_api = Api(auth_bp, version="1.0", title="Authentication API", description="Endpoints for user authentication of React Frontend")
auth_ns = Namespace("auth", description="Authentication Endpoints")
auth_api.add_namespace(auth_ns)


"""
    Flask RestX routes (based on Flask-RESTX documentation and official example.)
"""
create_account_input = create_account_model(auth_ns)
logging_in_input = logging_in_model(auth_ns)


def normalize_roles(account_type):
    """
    Normalize incoming account_type into:
    (is_primary, is_support, normalized_account_type, default_active_role)
    """
    is_primary = False
    is_support = False

    if account_type == "primary":
        is_primary = True
    elif account_type == "support":
        is_support = True
    elif account_type == "both":
        is_primary = True
        is_support = True
    elif isinstance(account_type, list):
        is_primary = "primary" in account_type
        is_support = "support" in account_type
    else:
        abort(400, "Invalid account_type.")

    if is_primary and is_support:
        normalized_account_type = "both"
        default_active_role = "primary"
    elif is_primary:
        normalized_account_type = "primary"
        default_active_role = "primary"
    elif is_support:
        normalized_account_type = "support"
        default_active_role = "support"
    else:
        abort(400, "At least one valid role must be selected.")

    return is_primary, is_support, normalized_account_type, default_active_role


def build_role_payload(user_doc: dict) -> dict:
    """
    Backward-compatible role payload builder.
    Handles old Firestore docs that only have is_primary / is_support.
    """
    is_primary = bool(user_doc.get("is_primary", False))
    is_support = bool(user_doc.get("is_support", False))

    stored_account_type = user_doc.get("account_type")
    if not stored_account_type:
        if is_primary and is_support:
            stored_account_type = "both"
        elif is_primary:
            stored_account_type = "primary"
        elif is_support:
            stored_account_type = "support"
        else:
            stored_account_type = None

    stored_active_role = user_doc.get("active_role")
    if stored_active_role not in ("primary", "support"):
        if is_primary:
            stored_active_role = "primary"
        elif is_support:
            stored_active_role = "support"
        else:
            stored_active_role = None

    return {
        "is_primary": is_primary,
        "is_support": is_support,
        "account_type": stored_account_type,
        "active_role": stored_active_role,
    }


@auth_ns.route("/account")
class Account(Resource):
    """
        TODO: Implement routes that are listed as not implemented.
        (PUT) Route to update user account information. (Currently not implemented, will implement in future if needed.)
    """
    @auth_ns.doc("get_account")
    @token_required
    def get(self):
        """
            (GET /account) Route to retrieve user account information, primarily user's first name and list of linked users.
        """
        try:
            user_id = g.uid
            user_data = get_user_data(user_id)

            if not user_data:
                abort(400, "User data does not exist in the database.")
            
            first_name = user_data.get("first_name")
            last_name = user_data.get("last_name")
            role_payload = build_role_payload(user_data)

            return make_response(jsonify({
                "id": user_id,
                "uid": user_id,
                "first_name": first_name,
                "last_name": last_name,
                **role_payload
            }), 200)
        except ValueError as e:
            abort(400, str(e))
        except RuntimeError as e:
            abort(500, str(e))

    @auth_ns.doc("update_active_role")
    @token_required
    def put(self):
        """
            (PUT /account) Route to update active role.
            Body: { "active_role": "primary" | "support" }
        """
        try:
            user_id = g.uid
            data = request.json or {}
            next_role = data.get("active_role")

            if next_role not in ("primary", "support"):
                abort(400, "active_role must be 'primary' or 'support'.")

            user_data = get_user_data(user_id)
            role_payload = build_role_payload(user_data)

            if next_role == "primary" and not role_payload["is_primary"]:
                abort(403, "User does not have primary capability.")
            if next_role == "support" and not role_payload["is_support"]:
                abort(403, "User does not have support capability.")

            update_user_active_role(user_id, next_role)
            role_payload["active_role"] = next_role

            return make_response(jsonify({
                "message": "Active role updated successfully.",
                **role_payload
            }), 200)
        except ValueError as e:
            abort(400, str(e))
        except RuntimeError as e:
            abort(500, str(e))

    
    @auth_ns.expect(create_account_input)
    @auth_ns.doc("create_account")
    def post(self):
        """
            (POST /account) Route to create a new user, using the "create_account" model as input.
        """
        data = request.json

        first_name = data.get("first_name")
        last_name = data.get("last_name")
        email = data.get("email")
        password = data.get("password")
        dob = data.get("dob")
        account_type = data.get("account_type")

        is_primary, is_support, normalized_account_type, active_role = normalize_roles(account_type)

        dob_full, dob_6digit = format_dob(dob)
        
        try:
            create_account(email, password)
            user = log_in(email, password)
            idToken = user.get("idToken")
            create_user_data(
                user.get("localId"),
                first_name,
                last_name,
                email,
                dob_full,
                dob_6digit,
                is_primary,
                is_support,
                normalized_account_type,
                active_role,
            )

            return make_response(jsonify({
                "message": "User created and logged in successfully.",
                "is_primary": is_primary,
                "is_support": is_support,
                "account_type": normalized_account_type,
                "active_role": active_role,
                "id": user.get("localId"),
                "uid": user.get("localId"),
                "first_name": first_name,
                "last_name": last_name,
                "idToken": idToken
                }), 201)
        except ValueError as e:
            abort(400, str(e))
        except RuntimeError as e:
            abort(500, str(e))

    @auth_ns.doc("delete_account")
    @token_required
    def delete(self):
        """
            (DELETE /account) Route to delete user account.
        """
        try:
            firebase_token = g.firebase_token
            user_id = g.uid

            delete_account(firebase_token)
            delete_user_data(user_id)
            session.clear()
            return make_response(jsonify({}), 204)
        except RuntimeError as e:
            abort(500, str(e))


@auth_ns.route("/account/login")
class AccountLogin(Resource):
     """
        (POST /login) Route to log in a user, using the "logging_in" model as input.
     """
     @auth_ns.expect(logging_in_input, validate=True)
     @auth_ns.doc("logging_in")
     def post(self):
        data = request.json

        email = data.get("email")
        password = data.get("password")
        # dob_input = data.get("dob")
        # _, dob_6digit = format_dob(dob_input)

        try:
            user = log_in(email, password)
            idToken = user.get("idToken")
  
            user_data_ref = firestore_db.collection("users").document(user.get("localId"))
            user_data_snapshot = user_data_ref.get()
            if not user_data_snapshot.exists:
                abort(400, "User data does not exist in the database.")

            stored_user = user_data_snapshot.to_dict()
            role_payload = build_role_payload(stored_user)

            # if dob_6digit != stored_dob_6digit:
            #     abort(400, "Verification using date of birth failed.")

            user_data_ref.update({
                "last_login": datetime.now()
            })
            return make_response(jsonify({
                "message": "User logged in successfully.",
                "id": user.get("localId"),
                "uid": user.get("localId"),
                "first_name": stored_user.get("first_name"),
                "last_name": stored_user.get("last_name"),
                **role_payload,
                "idToken": idToken
                }), 200)
        except ValueError as e:
            abort(400, str(e))
        except RuntimeError as e:
            abort(500, str(e))


@auth_ns.route("/account/logout")
class AccountLogout(Resource):
    """
        (POST /account/logout) Route to log out a user.
    """
    @auth_ns.doc("logout")
    @token_required
    def post(self):
        session.clear()
        return make_response(jsonify({"message": "User has been logged out successfully."}), 200)


@auth_ns.route("/account/reset_password")
class AccountResetPassword(Resource):
    """
        (POST /account/reset_password) Route to reset a user's password.
    """
    @auth_ns.doc("reset_password")
    def post(self):
        data = request.json

        email = data.get("email")

        try:
            send_password_reset(email)
            return make_response(jsonify({"message": "Password reset email has been sent."}), 200)
        except ValueError as e:
            abort(400, str(e))
        except RuntimeError as e:
            abort(500, str(e))