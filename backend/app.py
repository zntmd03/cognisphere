import os

from flask import Flask, request

from auth import auth_bp
from database import database_bp
from games import number_logic_bp, speed_listening_bp, sound_bp
from grammar_checker import grammar_checker_bp
from rl import rl_bp
from rl.rl_routes_global import bp_rl_global
from rl.routes_gameplay_logging import bp_gameplay_logging, bp_game_complete

from config import app_config

def create_app():
    app = Flask(__name__)
    app.config.from_object(app_config)
    
    @app.before_request
    def log_request_info():
        print(f"=== Incoming Request ===")
        print(f"URL: {request.url}")
        print(f"Method: {request.method}")
        print(f"Headers: {dict(request.headers)}")
        print(f"=======================")
    
    # CORS configuration - handle all CORS manually
    @app.after_request
    def after_request(response):
        allowed_origin = os.environ.get('FRONTEND_URL', 'http://localhost:3000')
        if 'Access-Control-Allow-Origin' not in response.headers:
            response.headers.add('Access-Control-Allow-Origin', allowed_origin)
            response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With')
            response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
            response.headers.add('Access-Control-Allow-Credentials', 'true')
        return response
    
    # Handle OPTIONS preflight requests
    @app.route('/api/<path:path>', methods=['OPTIONS'])
    def handle_options(path):
        allowed_origin = os.environ.get('FRONTEND_URL', 'http://localhost:3000')
        response = app.make_default_options_response()
        response.headers['Access-Control-Allow-Origin'] = allowed_origin
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization,X-Requested-With'
        response.headers['Access-Control-Allow-Methods'] = 'GET,PUT,POST,DELETE,OPTIONS'
        response.headers['Access-Control-Allow-Credentials'] = 'true'
        return response

    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(database_bp, url_prefix="/api")
    app.register_blueprint(number_logic_bp, url_prefix="/api")
    app.register_blueprint(speed_listening_bp, url_prefix="/api")
    app.register_blueprint(sound_bp, url_prefix="/api")
    app.register_blueprint(grammar_checker_bp, url_prefix="/api")
    app.register_blueprint(rl_bp, url_prefix="/api")
    app.register_blueprint(bp_rl_global)
    app.register_blueprint(bp_gameplay_logging)
    app.register_blueprint(bp_game_complete)

    return app

app = create_app()

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5000))
    if os.getenv("GOOGLE_CLOUD_PROJECT"):
        # Production (Cloud Run)
        app.run(host='0.0.0.0', port=port, debug=app.config["DEBUG"])
    else:
        # Local development
        app.run(host='localhost', port=port, debug=True)
